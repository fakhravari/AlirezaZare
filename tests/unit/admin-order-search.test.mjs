import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("order search sends the query and filters to the server", async () => {
  const view = await readFile("Admin/Areas/Store/Views/Features/Orders.cshtml", "utf8");
  const script = await readFile("Admin/wwwroot/js/admin-data.js", "utf8");
  assert.match(view, /name="q"[^>]*placeholder="[^"]*ایمیل/);
  const loader = script.slice(script.indexOf("async function loadOrders("), script.indexOf("async function loadCustomers("));
  assert.match(loader, /queryValue\(filter, "q"\)/);
  assert.match(loader, /api\.searchParams\.set\("q", query\)/);
  assert.match(loader, /\["status", "from", "to"\]/);
});

test("order search handles email, localized order digits and Persian letter variants", async () => {
  const source = await readFile("Data/Infrastructure/Store/StoreOrdersAdminData.cs", "utf8");
  const search = source.slice(source.indexOf("public async Task<OrderListData> ReadOrdersAsync"), source.indexOf("public async Task<OrderDetailsData?>"));
  assert.match(search, /x\.profile\.Email\.Contains\(search\)/);
  assert.match(search, /x\.order\.Id == orderIdSearch\.Value/);
  assert.match(search, /orderNumberChars\[index\] >= '۰' && orderNumberChars\[index\] <= '۹'/);
  assert.match(search, /orderNumberChars\[index\] >= '٠' && orderNumberChars\[index\] <= '٩'/);
  assert.match(search, /\.WhereSearch\(/);
  assert.match(search, /\(x\.profile\.FirstName \+ " " \+ x\.profile\.LastName\)\.Contains\(search\)/);
  assert.match(search, /statusName == null \|\| x\.order\.StatusReference\.NameEn == statusName/);
});
