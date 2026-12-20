import assert from "node:assert/strict";
import { test } from "node:test";
import { findNestedLinkButtons, findUnstableDemo, scanSource, walkTsx } from "./click-guard.mjs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

test("flags a Button nested in a Link without asChild", () => {
  const hits = findNestedLinkButtons(`
        <Link to="/pricing">
          <Button size="sm">Pricing</Button>
        </Link>
  `);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].kind, "link-wraps-button");
});

test("allows Button asChild wrapping a Link", () => {
  const hits = findNestedLinkButtons(`
        <Button size="sm" asChild>
          <Link to="/pricing">Pricing</Link>
        </Button>
  `);
  assert.equal(hits.length, 0);
});

test("flags demo letters minted with uid or now", () => {
  const hits = findUnstableDemo(`
function sampleInvoice() {
  return { id: uid(), createdAt: new Date().toISOString(), day: todayISO() };
}
function demoClients() {}
`);
  assert.deepEqual(
    hits.map((h) => h.snippet),
    ["uid()", "new Date()", "todayISO()"],
  );
});

test("src tree currently has no nested link-buttons or unstable demo letters", () => {
  const hits = scanSource(walkTsx(join(ROOT, "src")));
  assert.deepEqual(hits, []);
});
