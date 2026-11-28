import { MANIFEST_REMOTE, URLS_REMOTE } from "./core/config.js";
import { createClipboardNotifier } from "./core/clipboard.js";
import {
  buildUrlsLookup,
  extractHost,
  fetchJsonFirst,
  resolveProviderDomainEntry,
} from "./core/registry.js";
import { createDirectoryController } from "./ui/directory.js";
import { createInspectorSheet } from "./ui/inspectorSheet.js";
import { createRegistryViewer } from "./ui/registryViewer.js";
import { createSourcesController } from "./ui/sources.js";

const state = {
  providers: [],
  urlsMap: {},
  activeType: "all",
  search: "",
  sortBy: "default",
  showDisabled: false,
  registryTab: "manifest",
  registryOpen: false,
  activeQrUrl: MANIFEST_REMOTE,
  activeQrLabel: "Manifest JSON",
  activeQrSourceId: "url-manifest",
  inspectedProvider: null,
};

const els = {
  topbar: document.getElementById("topbar"),
  stats: document.getElementById("stats"),
  resultCount: document.getElementById("result-count"),
  grid: document.getElementById("provider-grid"),
  filters: document.getElementById("type-filters"),
  search: document.getElementById("search-input"),
  searchClearBtn: document.getElementById("search-clear-btn"),
  sortSelect: document.getElementById("sort-select"),
  showDisabled: document.getElementById("show-disabled"),
  banner: document.getElementById("status-banner"),
  qrCanvas: document.getElementById("qr-canvas"),
  qrCaption: document.getElementById("qr-caption"),
  qrValue: document.getElementById("qr-value"),
  qrCopyBtn: document.getElementById("qr-copy-btn"),
  qrDownloadBtn: document.getElementById("qr-download-btn"),
  registryHeading: document.getElementById("registry-heading"),
  manifestDrawer: document.getElementById("manifest-drawer"),
  manifestCode: document.getElementById("manifest-code"),
  toggleManifestBtn: document.getElementById("toggle-manifest-btn"),
  copyManifestJsonBtn: document.getElementById("copy-manifest-json-btn"),
  openManifestLink: document.getElementById("open-manifest-link"),
  sheetBackdrop: document.getElementById("sheet-backdrop"),
  sheet: document.getElementById("package-sheet"),
  sheetDragHandle: document.getElementById("sheet-drag-handle"),
  sheetIconSlot: document.getElementById("sheet-icon-slot"),
  sheetTitle: document.getElementById("sheet-title"),
  sheetSubtitle: document.getElementById("sheet-subtitle"),
  sheetCloseBtn: document.getElementById("sheet-close-btn"),
  sheetBody: document.getElementById("sheet-body"),
  toast: document.getElementById("toast"),
  toastMsg: document.getElementById("toast-msg"),
};

function prefersReducedMotion() {
  return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

function isSheetMobileMode() {
  return Boolean(window.matchMedia && window.matchMedia("(max-width: 639px)").matches);
}

const { showToast, copyText } = createClipboardNotifier(els.toast, els.toastMsg);
const sources = createSourcesController(els, state, { copyText, showToast });
const registryViewer = createRegistryViewer(els, state, { copyText, prefersReducedMotion });
const inspectorSheet = createInspectorSheet(els, state, {
  copyText,
  updateQr: sources.updateQr,
  prefersReducedMotion,
  isSheetMobileMode,
});
const directory = createDirectoryController(els, state, {
  copyText,
  updateQr: sources.updateQr,
  openPackageSheet: inspectorSheet.open,
  prefersReducedMotion,
});

window.addEventListener(
  "scroll",
  () => {
    els.topbar.classList.toggle("is-scrolled", window.scrollY > 8);
  },
  { passive: true },
);

sources.wire();
registryViewer.wire();
inspectorSheet.wire();
directory.wire();

async function init() {
  sources.updateQr(state.activeQrUrl, state.activeQrLabel, state.activeQrSourceId);

  const manifestPromise = fetchJsonFirst(["../manifest.json", "./manifest.json", MANIFEST_REMOTE]);
  const urlsPromise = fetchJsonFirst(["../urls.json", "./urls.json", URLS_REMOTE]).catch(() => ({}));

  try {
    const [manifest, urlsData] = await Promise.all([manifestPromise, urlsPromise]);
    if (!Array.isArray(manifest)) {
      throw new Error("manifest.json must be an array");
    }

    state.urlsMap = urlsData && typeof urlsData === "object" ? urlsData : {};
    const lookup = buildUrlsLookup(state.urlsMap);

    state.providers = manifest.map((item) => {
      const domainEntry = resolveProviderDomainEntry(item, lookup);
      return {
        ...item,
        _domainEntry: domainEntry,
        _domainHost: domainEntry ? extractHost(domainEntry.url) : "",
      };
    });

    registryViewer.render();
    directory.renderStats();
    directory.renderTypeFilters();
    directory.renderProviders();
  } catch (err) {
    els.resultCount.textContent = "Unavailable";
    els.banner.textContent = `Failed to load manifest.json: ${err.message}`;
    els.banner.classList.remove("hidden");
  }
}

init();
