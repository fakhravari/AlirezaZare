import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL('../../' + path, import.meta.url), 'utf8');

test('warehouse queue requires verified payment for every order', async () => {
    const api = await read('Data/Infrastructure/Warehouse/StorePaidOrderDispatchData.cs');
    const controller = await read('Admin/Areas/Store/Controllers/Api/StorePaidOrdersDispatchApiController.cs');
    const client = await read('Admin/wwwroot/js/admin-paid-orders-dispatch.js');
    for (const expected of ['payment.StatusReference.NameEn == StoreOrderStatusNames.PaymentConfirmed', 'payment.Amount == x.order.TotalAmount', 'payment.PaidAtUtc != null']) assert.ok(api.includes(expected), expected);
    assert.ok(controller.includes('[Authorize(Roles = "system.full-access")]'));
    assert.match(api, /!payments\.Any\(payment => payment\.IdOrder == order\.Id && payment\.Amount == order\.TotalAmount\)/);
    assert.doesNotMatch(api, /demo-order-|IsSample/);
    assert.ok(client.includes('checkbox.disabled = !canDispatch'));
});

test('warehouse queue limits access to the page permission and configured warehouse', async () => {
    const api = await read('Admin/Areas/Store/Controllers/Api/StorePaidOrdersDispatchApiController.cs');
    const filter = await read('Admin/Security/AdminAuthentication.cs');
    assert.ok(filter.includes('feature = "order-confirmation"'));
    assert.ok(api.includes('if (!warehouseQueue) return Forbid()'));
    assert.match(api, /User\.HasClaim\("admin_warehouse",\s*warehouseId\.Value/);
});

test('shipping status changes require a dated, matching verified payment', async () => {
    const data = await read('Data/Infrastructure/Store/StoreOrdersAdminData.cs');
    assert.match(data, /p\.IdStatus == OrderPaymentStatus\.Paid && p\.Amount == order\.TotalAmount && p\.PaidAtUtc != null/);
    assert.match(data, /FROM \[Store\]\.\[Order\] WITH \(UPDLOCK, ROWLOCK\) WHERE \[Id\] = \{id\}/);
});

test('dispatch serializes order selection and reports SQL deadlocks as conflicts', async () => {
    const data = await read('Data/Infrastructure/Warehouse/StorePaidOrderDispatchData.cs');
    assert.match(data, /FROM \[Store\]\.\[Order\] WITH \(UPDLOCK, ROWLOCK\)/);
    assert.match(data, /catch \(Exception exception\) when \(IsDeadlock\(exception\)\)/);
    assert.match(data, /SqlException \{ Number: 1205 \}/);
});
