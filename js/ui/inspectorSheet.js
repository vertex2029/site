import { escapeHtml, formatTypeLabel } from "../core/config.js";
import { providerModuleUrl } from "../core/registry.js";
import { projectMomentum, rubberband, stepSpring } from "../core/spring.js";
import { createIconNode } from "./icons.js";

/** Controller for the Apple-style Package Inspector modal / drag-to-dismiss sheet. */
export function createInspectorSheet(els, state, { copyText, updateQr, prefersReducedMotion, isSheetMobileMode }) {
  const anim = {
    rafId: null,
    isOpen: false,
    y: 0,
    vy: 0,
    scale: 0.96,
    vScale: 0,
    opacity: 0,
    lastTrigger: null,
  };

  function cancelAnimation() {
    if (anim.rafId !== null) {
      cancelAnimationFrame(anim.rafId);
      anim.rafId = null;
    }
  }

  function applyFrame() {
    if (isSheetMobileMode()) {
      els.sheet.style.transform = `translate3d(0, ${anim.y.toFixed(2)}px, 0)`;
      els.sheet.style.opacity = String(anim.opacity);
      const h = Math.max(els.sheet.offsetHeight || 420, 260);
      const progress = Math.max(0, Math.min(1, 1 - anim.y / h));
      els.sheetBackdrop.style.opacity = String(progress);
    } else {
      els.sheet.style.transform = `translate3d(0, ${anim.y.toFixed(2)}px, 0) scale(${anim.scale.toFixed(4)})`;
      els.sheet.style.opacity = String(anim.opacity);
      els.sheetBackdrop.style.opacity = String(anim.opacity);
    }
  }

  function runSpring({ targetY, targetScale, targetOpacity, dampingRatio, response, onDone }) {
    cancelAnimation();

    if (prefersReducedMotion()) {
      anim.y = 0;
      anim.vy = 0;
      anim.scale = 1;
      anim.vScale = 0;
      anim.opacity = targetOpacity;
      els.sheet.style.transform = "none";
      els.sheet.style.opacity = String(targetOpacity);
      els.sheetBackdrop.style.opacity = String(targetOpacity);
      onDone && onDone();
      return;
    }

    const target = { y: targetY, scale: targetScale, opacity: targetOpacity };
    let lastTime = performance.now();

    function tick(now) {
      const dt = Math.min((now - lastTime) / 1000, 0.032);
      lastTime = now;

      const settled = stepSpring(anim, target, dampingRatio, response, dt);
      applyFrame();

      if (settled) {
        anim.y = targetY;
        anim.vy = 0;
        anim.scale = targetScale;
        anim.vScale = 0;
        anim.opacity = targetOpacity;
        applyFrame();
        anim.rafId = null;
        onDone && onDone();
        return;
      }

      anim.rafId = requestAnimationFrame(tick);
    }

    anim.rafId = requestAnimationFrame(tick);
  }

  function populate(item) {
    els.sheetIconSlot.innerHTML = "";
    els.sheetIconSlot.appendChild(createIconNode(item));
    els.sheetTitle.textContent = item.display_name || item.value;
    els.sheetSubtitle.textContent = `${item.value} · v${item.version}`;

    const domainEntry = item._domainEntry;
    const entryUrl = providerModuleUrl(item, "catalog");
    const modules = ["catalog", "posts", "meta", "stream"];
    if (item.hasSettings) modules.push("settings");

    const statusHtml =
      '<div class="sheet-meta-row">' +
      `<span class="tag">${escapeHtml(formatTypeLabel(item.type || "global"))}</span>` +
      `<span class="tag ${item.disabled ? "tag-off" : "tag-ok"}">${item.disabled ? "Disabled" : "Active"}</span>` +
      (item.hasSettings ? '<span class="tag">Configurable Settings</span>' : "") +
      (item.moduleVersionHeader ? '<span class="tag">Version Header</span>' : "") +
      "</div>";

    let sourceHtml = "";
    if (domainEntry && domainEntry.url) {
      sourceHtml =
        '<div class="sheet-section">' +
        '<div class="sheet-section-title">Upstream Source Domain</div>' +
        '<div class="sheet-item">' +
        '<div class="sheet-item-info">' +
        `<span class="sheet-item-label">${escapeHtml(domainEntry.name || item.display_name)}</span>` +
        `<a class="sheet-item-val sheet-item-link" href="${escapeHtml(domainEntry.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(domainEntry.url)}</a>` +
        "</div>" +
        '<div class="sheet-item-actions">' +
        `<button type="button" class="btn" data-sheet-copy="${escapeHtml(domainEntry.url)}" data-sheet-label="source URL">Copy</button>` +
        "</div></div></div>";
    }

    const entryHtml =
      '<div class="sheet-section">' +
      '<div class="sheet-section-title">Install Entry Point</div>' +
      '<div class="sheet-item">' +
      '<div class="sheet-item-info">' +
      '<span class="sheet-item-label">Catalog Bundle URL</span>' +
      `<code class="sheet-item-val">${escapeHtml(entryUrl)}</code>` +
      "</div>" +
      '<div class="sheet-item-actions">' +
      `<button type="button" class="btn btn-primary" data-sheet-copy="${escapeHtml(entryUrl)}" data-sheet-label="${escapeHtml(`${item.display_name || item.value} catalog.js`)}">Copy</button>` +
      `<button type="button" class="btn" data-sheet-qr="${escapeHtml(entryUrl)}" data-sheet-qr-label="${escapeHtml(`${item.display_name || item.value} (catalog.js)`)}">QR</button>` +
      "</div></div></div>";

    const moduleRows = modules
      .map((mod) => {
        const modUrl = providerModuleUrl(item, mod);
        return (
          '<div class="sheet-item">' +
          '<div class="sheet-item-info">' +
          `<span class="sheet-item-label">${escapeHtml(mod)}.js</span>` +
          `<code class="sheet-item-val">${escapeHtml(modUrl)}</code>` +
          "</div>" +
          '<div class="sheet-item-actions">' +
          `<button type="button" class="btn" data-sheet-copy="${escapeHtml(modUrl)}" data-sheet-label="${escapeHtml(`${mod}.js URL`)}">Copy</button>` +
          "</div></div>"
        );
      })
      .join("");

    const cleanManifestEntry = {
      display_name: item.display_name,
      value: item.value,
      version: item.version,
      icon: item.icon || "",
      type: item.type || "global",
      disabled: Boolean(item.disabled),
    };
    if (item.hasSettings) cleanManifestEntry.hasSettings = true;
    if (item.moduleVersionHeader) cleanManifestEntry.moduleVersionHeader = true;

    const jsonStr = JSON.stringify(cleanManifestEntry, null, 2);
    const manifestHtml =
      '<div class="sheet-section">' +
      '<div class="sheet-section-title">Manifest Entry</div>' +
      `<pre class="sheet-code"><code>${escapeHtml(jsonStr)}</code></pre>` +
      '<div class="sheet-item-actions">' +
      `<button type="button" class="btn" data-sheet-copy="${escapeHtml(jsonStr)}" data-sheet-label="manifest entry JSON">Copy Entry JSON</button>` +
      "</div></div>";

    els.sheetBody.innerHTML =
      statusHtml +
      sourceHtml +
      entryHtml +
      `<div class="sheet-section"><div class="sheet-section-title">Package Modules</div><div class="sheet-item-list">${moduleRows}</div></div>` +
      manifestHtml;

    els.sheetBody.querySelectorAll("[data-sheet-copy]").forEach((btn) => {
      btn.addEventListener("click", () => {
        copyText(btn.getAttribute("data-sheet-copy"), btn.getAttribute("data-sheet-label") || "value");
      });
    });

    els.sheetBody.querySelectorAll("[data-sheet-qr]").forEach((btn) => {
      btn.addEventListener("click", () => {
        updateQr(btn.getAttribute("data-sheet-qr"), btn.getAttribute("data-sheet-qr-label") || "Package", null);
        close();
        els.qrCanvas.scrollIntoView({
          behavior: prefersReducedMotion() ? "auto" : "smooth",
          block: "center",
        });
      });
    });
  }

  function open(item, triggerEl) {
    state.inspectedProvider = item;
    anim.lastTrigger = triggerEl || document.activeElement;
    populate(item);

    const wasOpen = anim.isOpen;
    anim.isOpen = true;
    els.sheetBackdrop.hidden = false;
    document.body.style.overflow = "hidden";

    if (!wasOpen) {
      if (isSheetMobileMode()) {
        const startH = Math.max(els.sheet.offsetHeight || 420, 320);
        anim.y = startH;
        anim.vy = 0;
        anim.scale = 1;
        anim.vScale = 0;
        anim.opacity = 1;
      } else {
        anim.y = 14;
        anim.vy = 0;
        anim.scale = 0.96;
        anim.vScale = 0;
        anim.opacity = 0;
      }
      applyFrame();
    }

    runSpring({
      targetY: 0,
      targetScale: 1,
      targetOpacity: 1,
      dampingRatio: 1.0,
      response: isSheetMobileMode() ? 0.34 : 0.26,
    });

    els.sheet.focus({ preventScroll: true });
  }

  function close(releaseVelocity) {
    if (!anim.isOpen) return;
    anim.isOpen = false;

    if (typeof releaseVelocity === "number" && Number.isFinite(releaseVelocity)) {
      anim.vy = releaseVelocity;
    }

    const mobile = isSheetMobileMode();
    const targetY = mobile ? Math.max(els.sheet.offsetHeight || 420, 360) : 12;

    runSpring({
      targetY,
      targetScale: mobile ? 1 : 0.96,
      targetOpacity: mobile ? 1 : 0,
      dampingRatio: 1.0,
      response: mobile ? 0.3 : 0.2,
      onDone: () => {
        if (!anim.isOpen) {
          els.sheetBackdrop.hidden = true;
          document.body.style.overflow = "";
          if (anim.lastTrigger && typeof anim.lastTrigger.focus === "function") {
            anim.lastTrigger.focus({ preventScroll: true });
          }
        }
      },
    });
  }

  function wireDrag() {
    const drag = {
      activePointerId: null,
      startY: 0,
      baseSheetY: 0,
      samples: [],
    };

    function recordSample(y) {
      const now = performance.now();
      drag.samples.push({ y, t: now });
      while (drag.samples.length > 6 || (drag.samples.length > 2 && now - drag.samples[0].t > 100)) {
        drag.samples.shift();
      }
    }

    function computeVelocity() {
      if (drag.samples.length < 2) return 0;
      const first = drag.samples[0];
      const last = drag.samples[drag.samples.length - 1];
      const dt = (last.t - first.t) / 1000;
      if (dt <= 0.002) return 0;
      return (last.y - first.y) / dt;
    }

    function onPointerDown(e) {
      if (!isSheetMobileMode() || !anim.isOpen) return;
      if (e.target.closest("button, a, input, select")) return;
      if (drag.activePointerId !== null) return;

      cancelAnimation();
      drag.activePointerId = e.pointerId;
      drag.startY = e.clientY;
      drag.baseSheetY = anim.y;
      drag.samples = [];
      recordSample(anim.y);
      try {
        els.sheet.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if unsupported
      }
    }

    function onPointerMove(e) {
      if (e.pointerId !== drag.activePointerId) return;
      const dy = e.clientY - drag.startY;
      const rawY = drag.baseSheetY + dy;
      const sheetHeight = Math.max(els.sheet.offsetHeight || 420, 260);
      anim.y = rawY < 0 ? rubberband(rawY, sheetHeight, 0.55) : rawY;
      anim.opacity = 1;
      recordSample(anim.y);
      applyFrame();
    }

    function onPointerUpOrCancel(e) {
      if (e.pointerId !== drag.activePointerId) return;
      drag.activePointerId = null;
      try {
        if (els.sheet.hasPointerCapture(e.pointerId)) {
          els.sheet.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }

      const vy = computeVelocity();
      const sheetHeight = Math.max(els.sheet.offsetHeight || 420, 260);
      const projected = anim.y + projectMomentum(vy, 0.992);

      if (projected > sheetHeight * 0.35 || vy > 560) {
        close(Math.max(vy, 240));
      } else {
        anim.vy = vy;
        runSpring({
          targetY: 0,
          targetScale: 1,
          targetOpacity: 1,
          dampingRatio: Math.abs(vy) > 350 ? 0.85 : 1.0,
          response: 0.32,
        });
      }
    }

    els.sheetDragHandle.addEventListener("pointerdown", onPointerDown);
    els.sheet.querySelector(".sheet-header").addEventListener("pointerdown", onPointerDown);
    els.sheet.addEventListener("pointermove", onPointerMove);
    els.sheet.addEventListener("pointerup", onPointerUpOrCancel);
    els.sheet.addEventListener("pointercancel", onPointerUpOrCancel);
  }

  function wire() {
    els.sheetCloseBtn.addEventListener("click", () => close());

    els.sheetBackdrop.addEventListener("click", (e) => {
      if (e.target === els.sheetBackdrop) close();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && anim.isOpen) {
        e.preventDefault();
        close();
      }
    });

    wireDrag();
  }

  return { open, close, wire };
}
