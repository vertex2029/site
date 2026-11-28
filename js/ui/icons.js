import { getInitials } from "../core/config.js";

/** Build a provider icon container with fallback initials and local ../assets/ fallback. */
export function createIconNode(item) {
  const wrap = document.createElement("span");
  wrap.className = "card-icon-wrap";

  const fb = document.createElement("span");
  fb.className = "card-fallback";
  fb.textContent = getInitials(item);
  wrap.appendChild(fb);

  if (item.icon) {
    const img = document.createElement("img");
    img.className = "card-icon";
    img.alt = item.display_name || item.value;
    img.decoding = "async";

    let triedLocal = false;
    img.addEventListener("load", () => {
      img.classList.add("is-loaded");
    });
    img.addEventListener("error", () => {
      if (!triedLocal) {
        const match = String(item.icon).match(/\/assets\/([^/?#]+)$/);
        if (match) {
          triedLocal = true;
          img.src = `../assets/${match[1]}`;
          return;
        }
      }
      img.parentNode && img.parentNode.removeChild(img);
    });

    img.src = item.icon;
    if (img.complete && img.naturalWidth > 0) {
      img.classList.add("is-loaded");
    }
    wrap.appendChild(img);
  }

  return wrap;
}
