/** Apple-style exponential decay projection for release momentum (px). */
export function projectMomentum(velocity, decelerationRate = 0.992) {
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

/** Progressive boundary resistance when dragging past an edge. */
export function rubberband(overshoot, dimension, constant = 0.55) {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

/** Step an uncoupled 2-channel spring (position + scale) with damping ratio and response. */
export function stepSpring(state, target, dampingRatio, response, dt) {
  const omega = (2 * Math.PI) / Math.max(response, 0.14);
  const stiffness = omega * omega;
  const damping = 2 * dampingRatio * omega;

  const ay = -stiffness * (state.y - target.y) - damping * state.vy;
  state.vy += ay * dt;
  state.y += state.vy * dt;

  const aScale = -stiffness * (state.scale - target.scale) - damping * state.vScale;
  state.vScale += aScale * dt;
  state.scale += state.vScale * dt;

  state.opacity += (target.opacity - state.opacity) * Math.min(1, dt * 16);

  const yDone = Math.abs(state.y - target.y) < 0.4 && Math.abs(state.vy) < 4;
  const sDone = Math.abs(state.scale - target.scale) < 0.001 && Math.abs(state.vScale) < 0.01;
  const oDone = Math.abs(state.opacity - target.opacity) < 0.01;

  return yDone && sDone && oDone;
}
