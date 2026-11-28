import { renderQrToCanvas } from "../core/qr.js";

/** Controller for Method 1 copy rows and Method 2 live QR handoff panel. */
export function createSourcesController(els, state, { copyText, showToast }) {
  function syncActiveSourceHighlight() {
    document.querySelectorAll("[data-source-row]").forEach((row) => {
      const id = row.getAttribute("data-source-row");
      const isActive = id === state.activeQrSourceId;
      row.classList.toggle("is-qr-active", isActive);
      const qrBtn = row.querySelector("[data-qr-target]");
      if (qrBtn) qrBtn.classList.toggle("is-active", isActive);
    });
  }

  function updateQr(url, label, sourceId = null) {
    state.activeQrUrl = url;
    state.activeQrLabel = label;
    state.activeQrSourceId = sourceId;
    els.qrCaption.textContent = `${label} — scan with your phone or TV camera.`;
    els.qrValue.textContent = url;
    els.qrValue.title = url;
    syncActiveSourceHighlight();
    try {
      renderQrToCanvas(els.qrCanvas, url);
    } catch (err) {
      showToast(`QR error: ${err.message}`);
    }
  }

  function wire() {
    document.querySelectorAll("[data-copy-target]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = document.getElementById(btn.getAttribute("data-copy-target"));
        const label = btn.getAttribute("data-copy-label") || "link";
        if (target) copyText(target.textContent.trim(), label);
      });
    });

    document.querySelectorAll("[data-qr-target]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetId = btn.getAttribute("data-qr-target");
        const target = document.getElementById(targetId);
        const label = btn.getAttribute("data-qr-label") || "Link";
        if (target) updateQr(target.textContent.trim(), label, targetId);
      });
    });

    els.qrCopyBtn.addEventListener("click", () => {
      copyText(state.activeQrUrl, state.activeQrLabel);
    });

    els.qrDownloadBtn.addEventListener("click", () => {
      const dataUrl = els.qrCanvas.toDataURL("image/png");
      const link = document.createElement("a");
      link.download = "vertex-providers-qr.png";
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      link.parentNode && link.parentNode.removeChild(link);
    });
  }

  return { updateQr, wire };
}
