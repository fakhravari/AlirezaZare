import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

test("store search matches Arabic and Persian characters, digits and diacritics", async () => {
  const source = await readFile("Shop/wwwroot/shop/js/core/ui-core.js", "utf8");
  const digits = source.slice(source.indexOf("  const persianDigits ="), source.indexOf("  const formatNumber ="));
  const normalizer = source.slice(source.indexOf("  const normalizeSearchText ="), source.indexOf("  const escapeHtml ="));
  const normalize = vm.runInNewContext(`${digits}\n${normalizer}\nnormalizeSearchText`);
  assert.equal(normalize("كِتاب ۱۲٣"), normalize("کتاب 123"));
  assert.equal(normalize("مـحصول\u200c آبی"), normalize("محصول آبی"));
});
