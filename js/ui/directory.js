import { escapeHtml, formatTypeLabel } from "../core/config.js";
import { filterAndSortProviders, providerModuleUrl } from "../core/registry.js";
import { createIconNode } from "./icons.js";

/** Controller for provider stats, search/sort/category toolbar, and card grid. */
export function createDirectoryController(
  els,
  state,
  { copyText, updateQr, openPackageSheet, prefersReducedMotion },
) {
  function syncSearchClear() {
    els.searchClearBtn.classList.toggle("hidden", els.search.value.length === 0);
  }

  function renderStats() {
    const total = state.providers.length;
    const active = state.providers.filter((p) => !p.disabled).length;
    const disabled = total - active;
    els.stats.innerHTML =
      `<span class="stat-pill"><span class="stat-num">${total}</span> Total</span>` +
      `<span class="stat-pill"><span class="stat-num stat-num-ok">${active}</span> Active</span>` +
      `<span class="stat-pill"><span class="stat-num stat-num-warn">${disabled}</span> Disabled</span>`;
  }

  function renderTypeFilters() {
    const counts = { all: state.providers.length };
    state.providers.forEach((p) => {
      const t = p.type || "other";
      counts[t] = (counts[t] || 0) + 1;
    });

    els.filters.innerHTML = "";
    Object.keys(counts).forEach((type) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `filter-pill${state.activeType === type ? " is-active" : ""}`;
      btn.setAttribute("aria-pressed", String(state.activeType === type));
      btn.innerHTML =
        `<span>${escapeHtml(formatTypeLabel(type))}</span>` +
        `<span class="filter-count">${counts[type]}</span>`;
      btn.addEventListener("click", () => {
        state.activeType = type;
        renderTypeFilters();
        renderProviders();
      });
      els.filters.appendChild(btn);
    });
  }

  function renderProviders() {
    const items = filterAndSortProviders(state.providers, state);
    els.resultCount.textContent = `${items.length} of ${state.providers.length} packages`;
    els.grid.innerHTML = "";

    if (items.length === 0) {
      els.banner.innerHTML =
        '<span>No provider packages match your current filter.</span>' +
        '<button type="button" class="btn" id="reset-filters-btn">Reset filters</button>';
      els.banner.classList.remove("hidden");
      const resetBtn = document.getElementById("reset-filters-btn");
      if (resetBtn) {
        resetBtn.addEventListener("click", () => {
          state.activeType = "all";
          state.search = "";
          state.showDisabled = false;
          state.sortBy = "default";
          els.search.value = "";
          els.showDisabled.checked = false;
          els.sortSelect.value = "default";
          syncSearchClear();
          renderTypeFilters();
          renderProviders();
        });
      }
      return;
    }
    els.banner.classList.add("hidden");

    const frag = document.createDocumentFragment();
    items.forEach((item) => {
      const card = document.createElement("article");
      card.className = `card${item.disabled ? " card-disabled" : ""}`;

      const top = document.createElement("div");
      top.className = "card-top";
      top.setAttribute("role", "button");
      top.setAttribute("tabindex", "0");
      top.setAttribute("aria-label", `Inspect ${item.display_name || item.value} package`);
      top.appendChild(createIconNode(item));

      const titleWrap = document.createElement("div");
      titleWrap.className = "card-title-wrap";
      const h3 = document.createElement("h3");
      h3.className = "card-title";
      h3.textContent = item.display_name || item.value;
      const idEl = document.createElement("div");
      idEl.className = "card-id";
      idEl.textContent = `${item.value} · v${item.version}`;
      titleWrap.appendChild(h3);
      titleWrap.appendChild(idEl);
      top.appendChild(titleWrap);

      top.addEventListener("click", () => openPackageSheet(item, top));
      top.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openPackageSheet(item, top);
        }
      });
      card.appendChild(top);

      const tags = document.createElement("div");
      tags.className = "card-tags";
      tags.innerHTML =
        `<span class="tag">${escapeHtml(formatTypeLabel(item.type || "global"))}</span>` +
        `<span class="tag ${item.disabled ? "tag-off" : "tag-ok"}">${item.disabled ? "Disabled" : "Active"}</span>` +
        (item.hasSettings ? '<span class="tag">Settings</span>' : "") +
        (item._domainHost && !item.hasSettings
          ? `<span class="tag tag-domain">${escapeHtml(item._domainHost)}</span>`
          : "");
      card.appendChild(tags);

      const actions = document.createElement("div");
      actions.className = "card-actions";
      const bundleUrl = providerModuleUrl(item, "catalog");

      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "btn btn-soft";
      copyBtn.textContent = "Copy Link";
      copyBtn.addEventListener("click", () => {
        copyText(bundleUrl, `${item.display_name || item.value} link`);
      });

      const qrBtn = document.createElement("button");
      qrBtn.type = "button";
      qrBtn.className = "btn";
      qrBtn.textContent = "QR";
      qrBtn.addEventListener("click", () => {
        updateQr(bundleUrl, `${item.display_name || item.value} (catalog.js)`, null);
        try {
          els.qrCanvas.scrollIntoView({
            behavior: prefersReducedMotion() ? "auto" : "smooth",
            block: "center",
          });
        } catch {
          els.qrCanvas.scrollIntoView();
        }
      });

      const detailsBtn = document.createElement("button");
      detailsBtn.type = "button";
      detailsBtn.className = "btn";
      detailsBtn.textContent = "Details";
      detailsBtn.addEventListener("click", () => openPackageSheet(item, detailsBtn));

      actions.appendChild(copyBtn);
      actions.appendChild(qrBtn);
      actions.appendChild(detailsBtn);
      card.appendChild(actions);

      frag.appendChild(card);
    });

    els.grid.appendChild(frag);
  }

  function wire() {
    els.search.addEventListener("input", () => {
      state.search = els.search.value;
      syncSearchClear();
      renderProviders();
    });

    els.searchClearBtn.addEventListener("click", () => {
      els.search.value = "";
      state.search = "";
      syncSearchClear();
      renderProviders();
      els.search.focus();
    });

    els.sortSelect.addEventListener("change", () => {
      state.sortBy = els.sortSelect.value;
      renderProviders();
    });

    els.showDisabled.addEventListener("change", () => {
      state.showDisabled = els.showDisabled.checked;
      renderProviders();
    });
  }

  return { renderStats, renderTypeFilters, renderProviders, wire };
}
