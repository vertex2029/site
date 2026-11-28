/** Create toast notification + clipboard copy helper with WebView fallback. */
export function createClipboardNotifier(toastEl, toastMsgEl) {
  let toastTimer = null;

  function showToast(msg) {
    toastMsgEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove("show");
    }, 2000);
  }

  async function copyText(text, label) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        showToast(`Copied ${label}`);
        return true;
      } catch {
        // Fallback for non-HTTPS LAN / WebView contexts
      }
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      ta.style.fontSize = "16px";
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      const ok = document.execCommand("copy");
      ta.parentNode && ta.parentNode.removeChild(ta);
      showToast(ok ? `Copied ${label}` : "Copy failed");
      return ok;
    } catch (err) {
      showToast(`Copy failed: ${err.message}`);
      return false;
    }
  }

  return { showToast, copyText };
}
