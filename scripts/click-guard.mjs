/**
 * Catch the two bugs that made Pricing / Tools / People clicks go nowhere:
 * a <button> nested in a <a>, and demo letters minted with fresh ids/dates
 * on every load (React then refuses to wire the click).
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

export function lineOf(source, index) {
  return source.slice(0, index).split("\n").length;
}

export function findNestedLinkButtons(source, file = "") {
  const hits = [];
  const re = /<Link\b[^>]*>\s*<Button\b([^>]*?)>/g;
  let m;
  while ((m = re.exec(source))) {
    if (/\basChild\b/.test(m[1])) continue;
    hits.push({
      file,
      line: lineOf(source, m.index),
      kind: "link-wraps-button",
      snippet: m[0].replace(/\s+/g, " ").slice(0, 140),
    });
  }
  return hits;
}

export function findUnstableDemo(source, file = "") {
  const start = source.indexOf("function sampleInvoice");
  const end = source.indexOf("function demoClients");
  if (start < 0 || end < 0 || end <= start) return [];
  const block = source.slice(start, end);
  const hits = [];
  for (const kind of ["uid()", "new Date()", "todayISO()"]) {
    let from = 0;
    while (true) {
      const at = block.indexOf(kind, from);
      if (at < 0) break;
      hits.push({
        file,
        line: lineOf(source, start + at),
        kind: "unstable-demo",
        snippet: kind,
      });
      from = at + kind.length;
    }
  }
  return hits;
}

export function scanSource(files) {
  const hits = [];
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    hits.push(...findNestedLinkButtons(source, file));
    if (file.endsWith("store.ts")) hits.push(...findUnstableDemo(source, file));
  }
  return hits;
}

export function walkTsx(dir, acc = []) {
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, name.name);
    if (name.isDirectory()) {
      if (name.name === "node_modules" || name.name === "dist") continue;
      walkTsx(path, acc);
    } else if (/\.(tsx|ts)$/.test(name.name)) {
      acc.push(path);
    }
  }
  return acc;
}

export async function findDomNests(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll("a button, button a")].map((el) => ({
      text: (el.innerText || "").replace(/\s+/g, " ").slice(0, 80),
      outer: el.tagName,
    })),
  );
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const files = walkTsx(join(ROOT, "src"));
  const hits = scanSource(files);
  if (hits.length) {
    console.error(JSON.stringify({ ok: false, hits }, null, 2));
    process.exit(1);
  }
  console.log(JSON.stringify({ ok: true, files: files.length, hits: 0 }));
}
