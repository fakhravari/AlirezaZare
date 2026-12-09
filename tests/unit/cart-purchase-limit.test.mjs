import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

function createCart(maxCartQuantity, variantId = 12) {
  const product = {id: 1, name: 'کالا', price: 1, image: 'images/item.webp'};
  const plans = {
    plans: [{id: 'regular', isDefault: true}, {id: 'special'}],
    offers: ['regular', 'special'].map(salesPlanId => ({productId: 1, salesPlanId, isEnabled: true, stockQuantity: 20, maxPurchaseQuantity: 99, maxCartQuantity: variantId ? 0 : maxCartQuantity})),
    inventoryVariants: variantId ? [{productId: 1, variantId, maxCartQuantity, stockBySalesPlan: {regular: 20, special: 20}}] : []
  };
  const document = {querySelector: selector => selector === '#storeSalesPlans' ? {textContent: JSON.stringify(plans)} : null, activeElement: null};
  const window = {HNProducts: [product]};
  const events = [];
  runInNewContext(readFileSync('Shop/wwwroot/shop/js/store/cart.js', 'utf8'), {window, document});
  const cart = window.HNCartModel.create({document, emit: (name, detail) => events.push({name, detail}), requireLogin: () => true, formatNumber: String, escapeHtml: String});
  return {cart, events, product, variantId};
}

for (const variantId of [12, null]) {
  test(`cart enforces the shared limit across plans for variant ${variantId}`, () => {
    const {cart, events, product} = createCart(1, variantId);
    cart.add({...product, variantId, salesPlanId: 'regular'});
    cart.add({...product, variantId, salesPlanId: 'special'});
    assert.equal(cart.read().length, 1);
    assert.equal(cart.read()[0].quantity, 1);
    const event = events.filter(entry => entry.name === 'hn:cart-stock-limit').at(-1);
    assert.equal(event.detail.reason, 'cart');
    assert.equal(event.detail.maxCartQuantity, 1);
    assert.equal(event.detail.stock, 20);
    cart.update('1', 2, 'regular', variantId);
    assert.equal(cart.read()[0].quantity, 1);
  });
}

test('cart save and order creation recheck the total for each product and variant', () => {
  const save = readFileSync('Data/Infrastructure/Account/AccountDataCommands.cs', 'utf8');
  const checkout = readFileSync('Data/Infrastructure/Account/AccountCheckoutData.cs', 'utf8');
  const start = save.indexOf('Task<AccountCartSaveResult> SaveCartAsync');
  const validation = save.indexOf('AccountCartSaveResult.PurchaseLimit', start);
  assert.ok(start >= 0 && validation > save.indexOf('BeginTransactionAsync', start) && validation < save.indexOf('ExecuteDeleteAsync', start));
  assert.match(save, /GroupBy\(line => new \{ line\.ProductId, line\.VariantId \}\)/);
  assert.match(save, /group\.Sum\(line => \(long\)line\.Quantity\) > limit\.Value/);
  assert.match(checkout, /cartLines\.Where\(item => item\.ProductId == line\.ProductId && item\.VariantId == line\.VariantId\)\.Sum\(item => \(long\)item\.Quantity\) > configuration\.MaxPurchaseQuantity/);
  assert.ok(checkout.indexOf('code = "purchase-limit"', checkout.indexOf('Task<CheckoutResult> CheckoutAsync')) < checkout.indexOf('db.StoreCustomerOrders.Add(order)'));
});
