#!/usr/bin/env node
/**
 * Live walk of Letterdue. Fails on dead pages, nested button-in-link,
 * hydration errors, and a few flows people actually tap.
 */
import { chromium } from "playwright";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { scanSource, walkTsx } from "./click-guard.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

export const ROUTES = [
  "/",
  "/pricing",
  "/help",
  "/login",
  "/privacy",
  "/terms",
  "/paid",
  "/pay-failed",
  "/app",
  "/app/clients",
  "/app/tools",
  "/app/settings",
  "/app/account",
  "/app/floor",
];

function collect(page) {
  const bag = { console: [], page: [] };
  page.on("console", (m) => {
    if (m.type() === "error") bag.console.push(m.text());
  });
  page.on("pageerror", (e) => bag.page.push(e.message));
  return bag;
}

export async function runUxSmoke(base = "http://127.0.0.1:8080") {
  const problems = [];
  const srcHits = scanSource(walkTsx(join(ROOT, "src")));
  for (const hit of srcHits) problems.push(`source ${hit.file}:${hit.line} ${hit.kind}`);

  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });

  const load = async (page, path) => {
    const bag = collect(page);
    const resp = await page.goto(base + path, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForSelector("html[data-letterdue='ready']", { timeout: 15000 });
    const nests = await page.evaluate(() => [...document.querySelectorAll("a button, button a")].length);
    const hydra = [...bag.console, ...bag.page].filter((t) => /hydrat/i.test(t));
    if ((resp?.status() ?? 0) >= 400) problems.push(`${path}: HTTP ${resp.status()}`);
    if (nests) problems.push(`${path}: ${nests} nested button/link`);
    if (hydra.length) problems.push(`${path}: hydration mismatch`);
    for (const err of bag.page) problems.push(`${path}: ${err}`);
  };

  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  for (const path of ROUTES) await load(page, path);

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
  for (const path of ["/", "/pricing", "/app", "/app/tools", "/app/clients", "/help"]) {
    await load(mobile, path);
  }
  await mobile.close();
  await page.close();

  const flow = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  try {
    await flow.goto(base + "/app/tools", { waitUntil: "domcontentloaded" });
    await flow.waitForSelector("html[data-letterdue='ready']", { timeout: 15000 });
    await flow.getByText("The workshop.").waitFor({ timeout: 8000 });
    await flow.locator("button").filter({ hasText: /^Bid$/ }).first().click();
    await flow.getByText("Hours for the job").waitFor({ timeout: 8000 });
    const start = flow.locator("button").filter({ hasText: "Start a bid with this number" });
    if (!(await start.count())) {
      const names = await flow.locator("button").evaluateAll((els) => els.map((e) => e.innerText.replace(/\s+/g, " ").trim()));
      problems.push(`tools: Start a bid missing after Bid tab (${names.join(" | ")})`);
    } else {
      await start.first().evaluate((el) => el.click());
      await flow.waitForURL(/\/app\/invoice\//, { timeout: 8000 });
    }
  } catch (err) {
    problems.push(`tools: ${err instanceof Error ? err.message : String(err)}`);
  }

  try {
    await flow.goto(base + "/help", { waitUntil: "domcontentloaded" });
    await flow.waitForSelector("html[data-letterdue='ready']", { timeout: 15000 });
    await flow.getByLabel("Search help").fill("bid");
    await flow.waitForTimeout(200);
    if ((await flow.locator("details.help-fold[open]").count()) < 1) {
      problems.push("help: search for bid did not open a fold");
    }
  } catch (err) {
    problems.push(`help: ${err instanceof Error ? err.message : String(err)}`);
  }

  try {
    await flow.goto(base + "/app/clients", { waitUntil: "domcontentloaded" });
    await flow.waitForSelector("html[data-letterdue='ready']", { timeout: 15000 });
    await flow.getByText("Northfield").first().waitFor({ timeout: 8000 });
    await flow.locator("button").filter({ hasText: /^Add client$/ }).evaluate((el) => el.click());
    await flow.getByText("New client").waitFor({ timeout: 5000 });
    await flow.locator("form input").first().fill("QA Smoke Client");
    await flow.locator("form").getByRole("button", { name: /Save client/ }).click();
    await flow.waitForTimeout(300);
    if (!(await flow.getByText("QA Smoke Client").count())) problems.push("people: add client did not land");
  } catch (err) {
    problems.push(`people: ${err instanceof Error ? err.message : String(err)}`);
  }

  try {
    await flow.goto(base + "/app/invoice/does-not-exist", { waitUntil: "domcontentloaded" });
    await flow.waitForSelector("html[data-letterdue='ready']", { timeout: 15000 });
    if (!(await flow.getByRole("link", { name: /Back to the desk/ }).count())) {
      problems.push("missing invoice: no way back to the desk");
    }
  } catch (err) {
    problems.push(`missing invoice: ${err instanceof Error ? err.message : String(err)}`);
  }

  try {
    await flow.goto(base + "/app", { waitUntil: "domcontentloaded" });
    await flow.waitForSelector("html[data-letterdue='ready']", { timeout: 15000 });
    await flow.waitForTimeout(400);
    const row = flow.locator('a[href*="/app/invoice/"]').first();
    if (await row.count()) {
      await row.click();
      await flow.waitForTimeout(400);
      if (!(await flow.getByRole("button", { name: "Duplicate" }).count())) problems.push("invoice: Duplicate missing");
      if (!(await flow.getByRole("button", { name: /Print/ }).count())) problems.push("invoice: Print missing");
    } else {
      problems.push("desk: no invoice rows");
    }
  } catch (err) {
    problems.push(`invoice: ${err instanceof Error ? err.message : String(err)}`);
  }

  await browser.close();
  return { ok: problems.length === 0, problems };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const out = await runUxSmoke(process.argv[2] || "http://127.0.0.1:8080");
  console.log(JSON.stringify(out, null, 2));
  if (!out.ok) process.exit(1);
}
