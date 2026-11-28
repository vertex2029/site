import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { createSiteServer, ROOT_DIR, SITE_DIR } from "../scripts/serve.js";
import {
  buildUrlsLookup,
  compareVersions,
  filterAndSortProviders,
  providerModuleUrl,
  resolveProviderDomainEntry,
} from "../js/core/registry.js";
import { createQrMatrix } from "../js/core/qr.js";
import { projectMomentum, rubberband, stepSpring } from "../js/core/spring.js";

const require = createRequire(import.meta.url);

function findBrowserExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || null;
}

test("registry helpers resolve domains, sort versions, and filter packages", () => {
  const lookup = buildUrlsLookup({
    Vega: { name: "vegamovies", url: "https://vegamovies.latino" },
    Moviesmod: { name: "Moviesmod", url: "https://moviesmod.fi" },
  });

  const sample = [
    { display_name: "VMovies", value: "vega", version: "2.52", type: "global", disabled: false },
    { display_name: "MoviesMod", value: "mod", version: "2.14", type: "global", disabled: false },
    { display_name: "MultiMovies", value: "multi", version: "1.5", type: "global", disabled: true },
  ].map((p) => ({
    ...p,
    _domainEntry: resolveProviderDomainEntry(p, lookup),
    _domainHost: resolveProviderDomainEntry(p, lookup)?.url || "",
  }));

  assert.equal(sample[0]._domainEntry.url, "https://vegamovies.latino");
  assert.equal(sample[1]._domainEntry.url, "https://moviesmod.fi");
  assert.equal(providerModuleUrl(sample[0], "catalog").endsWith("/dist/vega/catalog.js"), true);
  assert(compareVersions("2.52", "2.14") < 0);

  const activeOnly = filterAndSortProviders(sample, { showDisabled: false });
  assert.equal(activeOnly.length, 2);

  const sortedByName = filterAndSortProviders(sample, { showDisabled: true, sortBy: "name" });
  assert.deepEqual(
    sortedByName.map((p) => p.value),
    ["mod", "multi", "vega"],
  );
});

test("QR encoder and spring helpers produce bounded outputs", () => {
  const qr = createQrMatrix("vertex-29");
  assert.equal(qr.size, 21);
  assert.equal(qr.modules.length, 21);

  assert(projectMomentum(1000, 0.992) > 0);
  assert(rubberband(-100, 400, 0.55) > -100 && rubberband(-100, 400, 0.55) < 0);

  const state = { y: 100, vy: 0, scale: 0.96, vScale: 0, opacity: 0 };
  for (let i = 0; i < 60; i++) {
    stepSpring(state, { y: 0, scale: 1, opacity: 1 }, 1.0, 0.3, 1 / 60);
  }
  assert(Math.abs(state.y) < 1);
  assert(Math.abs(state.scale - 1) < 0.01);
});

test("browser layout, alignment, overflow, and interactive flows across viewports", async (t) => {
  const pwDir = path.join(ROOT_DIR, "node_modules", "playwright-core");
  const executablePath = findBrowserExecutable();
  if (!fs.existsSync(pwDir) || !executablePath) {
    t.skip("Playwright or browser binary not available in this environment");
    return;
  }

  const { chromium } = require(pwDir);
  const server = createSiteServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ executablePath, headless: true });

  try {
    const viewports = [
      { name: "desktop-1280", width: 1280, height: 800, desktop: true },
      { name: "tablet-820", width: 820, height: 1180, desktop: false },
      { name: "mobile-390", width: 390, height: 844, desktop: false },
      { name: "mobile-320", width: 320, height: 568, desktop: false },
    ];

    for (const vp of viewports) {
      const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
      page.on("console", (msg) => {
        if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
      });

      await page.goto(`${baseUrl}/site/`, { waitUntil: "domcontentloaded" });
      await page.waitForSelector("#provider-grid .card", { timeout: 5000 });
      await page.waitForTimeout(250);

      const layout = await page.evaluate(() => {
        const rect = (el) => el.getBoundingClientRect();
        const methods = [...document.querySelectorAll(".methods-grid > .panel")].map((el) => {
          const r = rect(el);
          return { top: Math.round(r.top), bottom: Math.round(r.bottom) };
        });

        const copyRowsOverflow = [...document.querySelectorAll(".copy-row")].some((row) => {
          const rr = rect(row);
          const pr = rect(row.parentElement);
          return rr.right > pr.right + 1 || rr.left < pr.left - 1;
        });

        const qrWell = document.querySelector(".qr-value-well");
        const qrPanel = document.querySelector(".qr-panel");
        const qrOverflow = rect(qrWell).right > rect(qrPanel).right + 1;

        const toolbarControls = [...document.querySelectorAll(".toolbar-main > *, .toolbar-controls > *")].map((el) => {
          const r = rect(el);
          return { cls: el.className, y: Math.round(r.y), h: Math.round(r.height) };
        });

        const cards = [...document.querySelectorAll("#provider-grid .card")];
        const rowsByY = new Map();
        for (const c of cards) {
          const r = rect(c);
          const yKey = Math.round(r.y);
          if (!rowsByY.has(yKey)) rowsByY.set(yKey, []);
          rowsByY.get(yKey).push({
            h: Math.round(r.height),
            topH: Math.round(rect(c.querySelector(".card-top")).height),
            actY: Math.round(rect(c.querySelector(".card-actions")).y - r.y),
          });
        }

        const rowHeightMismatch = [...rowsByY.values()].some((rowCards) => {
          const first = rowCards[0];
          return rowCards.some(
            (c) => Math.abs(c.h - first.h) > 1 || Math.abs(c.topH - first.topH) > 1 || Math.abs(c.actY - first.actY) > 1,
          );
        });

        const blankIcons = [...document.querySelectorAll("#provider-grid .card")].filter((c) => {
          const fb = c.querySelector(".card-fallback");
          const img = c.querySelector(".card-icon.is-loaded");
          return !fb && !img;
        }).length;

        return {
          scrollW: document.documentElement.scrollWidth,
          innerW: window.innerWidth,
          methods,
          copyRowsOverflow,
          qrOverflow,
          toolbarControls,
          cardCount: cards.length,
          rowHeightMismatch,
          blankIcons,
        };
      });

      assert.equal(errors.length, 0, `${vp.name} console/page errors: ${errors.join("; ")}`);
      assert(layout.scrollW <= layout.innerW, `${vp.name} overflow: ${layout.scrollW} > ${layout.innerW}`);
      assert(!layout.copyRowsOverflow, `${vp.name} copy-row overflowed parent panel`);
      assert(!layout.qrOverflow, `${vp.name} QR value well overflowed QR panel`);
      assert(layout.cardCount > 0, `${vp.name} rendered 0 provider cards`);
      assert(!layout.rowHeightMismatch, `${vp.name} card row height/alignment mismatch`);
      assert.equal(layout.blankIcons, 0, `${vp.name} had blank icon boxes`);

      if (vp.desktop) {
        assert.equal(layout.methods.length, 2);
        assert(Math.abs(layout.methods[0].top - layout.methods[1].top) <= 1);
        assert(Math.abs(layout.methods[0].bottom - layout.methods[1].bottom) <= 1);
        const mainControls = layout.toolbarControls.filter((c) =>
          ["search-wrap", "select-wrap", "switch-control"].includes(c.cls),
        );
        assert(mainControls.every((c) => Math.abs(c.h - mainControls[0].h) <= 1));
        assert(mainControls.every((c) => Math.abs(c.y - mainControls[0].y) <= 1));
      }

      if (vp.name === "desktop-1280") {
        await page.click('[data-qr-target="url-short"]');
        assert.equal(await page.textContent("#qr-value"), "vertex-29");

        await page.click('[data-registry-tab="urls"]');
        assert.equal(await page.textContent("#registry-heading"), "urls.json");

        await page.click("#toggle-manifest-btn");
        await page.waitForTimeout(260);
        assert.equal(await page.getAttribute("#toggle-manifest-btn", "aria-expanded"), "true");

        await page.fill("#search-input", "vega");
        const filteredCount = await page.locator("#provider-grid .card").count();
        assert(filteredCount >= 1 && filteredCount < 10);

        await page.click("#search-clear-btn");
        assert.equal(await page.inputValue("#search-input"), "");

        await page.click("#provider-grid .card:first-child .card-actions button:last-child");
        await page.waitForTimeout(320);
        assert.equal(await page.getAttribute("#sheet-backdrop", "hidden"), null);

        await page.keyboard.press("Escape");
        await page.waitForTimeout(350);
        assert.notEqual(await page.getAttribute("#sheet-backdrop", "hidden"), null);
      }

      await page.close();
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
  assert(fs.existsSync(path.join(SITE_DIR, "index.html")));
});
