import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { ROUTES } from "./ux-smoke.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

test("ux-smoke walks the public and desk routes", () => {
  for (const path of ["/", "/pricing", "/help", "/login", "/app", "/app/clients", "/app/tools", "/app/settings"]) {
    assert.equal(ROUTES.includes(path), true, path);
  }
});

test("ux-smoke still checks source nests and live flows", () => {
  const src = readFileSync(join(ROOT, "scripts/ux-smoke.mjs"), "utf8");
  assert.match(src, /scanSource/);
  assert.match(src, /Start a bid with this number/);
  assert.match(src, /Back to the desk/);
  assert.match(src, /hydrat/);
});
