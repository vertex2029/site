import { MANIFEST_REMOTE, URLS_REMOTE } from "../core/config.js";

/** Controller for the manifest.json / urls.json tabbed JSON drawer. */
export function createRegistryViewer(els, state, { copyText, prefersReducedMotion }) {
  function render() {
    const isUrls = state.registryTab === "urls";
    els.registryHeading.textContent = isUrls ? "urls.json" : "manifest.json";
    els.openManifestLink.href = isUrls ? URLS_REMOTE : MANIFEST_REMOTE;
    const payload = isUrls ? state.urlsMap : state.providers;
    els.manifestCode.textContent = JSON.stringify(payload, null, 2);

    if (state.registryOpen && els.manifestDrawer.style.height !== "auto") {
      els.manifestDrawer.style.height = `${els.manifestDrawer.scrollHeight}px`;
    }
  }

  function setOpen(open) {
    state.registryOpen = open;
    els.toggleManifestBtn.textContent = open ? "Hide JSON" : "Show JSON";
    els.toggleManifestBtn.setAttribute("aria-expanded", String(open));
    els.manifestDrawer.setAttribute("aria-hidden", String(!open));

    const drawer = els.manifestDrawer;
    if (prefersReducedMotion()) {
      drawer.classList.toggle("is-open", open);
      drawer.style.height = open ? "auto" : "0px";
      return;
    }

    if (open) {
      drawer.classList.add("is-open");
      drawer.style.height = `${drawer.scrollHeight}px`;
      const onOpenEnd = (e) => {
        if (e.propertyName !== "height") return;
        drawer.removeEventListener("transitionend", onOpenEnd);
        if (state.registryOpen) drawer.style.height = "auto";
      };
      drawer.addEventListener("transitionend", onOpenEnd);
    } else {
      const currentHeight = drawer.scrollHeight;
      drawer.style.height = `${currentHeight}px`;
      void drawer.offsetHeight;
      drawer.classList.remove("is-open");
      drawer.style.height = "0px";
    }
  }

  function wire() {
    document.querySelectorAll("[data-registry-tab]").forEach((tabBtn) => {
      tabBtn.addEventListener("click", () => {
        state.registryTab = tabBtn.getAttribute("data-registry-tab") || "manifest";
        document.querySelectorAll("[data-registry-tab]").forEach((b) => {
          const active = b === tabBtn;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-selected", String(active));
        });
        render();
      });
    });

    els.toggleManifestBtn.addEventListener("click", () => {
      setOpen(!state.registryOpen);
    });

    els.copyManifestJsonBtn.addEventListener("click", () => {
      const isUrls = state.registryTab === "urls";
      const payload = isUrls ? state.urlsMap : state.providers;
      copyText(JSON.stringify(payload, null, 2), isUrls ? "urls.json" : "manifest.json");
    });
  }

  return { render, setOpen, wire };
}
