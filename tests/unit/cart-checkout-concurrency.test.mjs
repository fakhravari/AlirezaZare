import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('cart save and checkout lock the account cart before reading or changing its items', () => {
  const save = readFileSync('Data/Infrastructure/Account/AccountDataCommands.cs', 'utf8');
  const checkout = readFileSync('Data/Infrastructure/Account/AccountCheckoutData.cs', 'utf8');
  const lock = 'FROM [Account].[Cart] WITH (UPDLOCK, HOLDLOCK) WHERE [IdProfile] = {profileId}';
  const saveStart = save.indexOf('Task<bool> SaveCartAsync');
  const checkoutStart = checkout.indexOf('Task<CheckoutResult> CheckoutAsync');
  assert.ok(save.indexOf(lock, saveStart) > saveStart && save.indexOf(lock, saveStart) < save.indexOf('var availableProducts', saveStart));
  assert.ok(checkout.indexOf(lock, checkoutStart) > checkoutStart && checkout.indexOf(lock, checkoutStart) < checkout.indexOf('var storedCartRows', checkoutStart));
});

test('checkout locks the coupon before the cart and counts uses before recording redemption', () => {
  const checkout = readFileSync('Data/Infrastructure/Account/AccountCheckoutData.cs', 'utf8');
  const start = checkout.indexOf('Task<CheckoutResult> CheckoutAsync');
  const couponLock = checkout.indexOf('FROM [Store].[Coupon] WITH (UPDLOCK, HOLDLOCK) WHERE [Code] = {couponCode}', start);
  const cartLock = checkout.indexOf('FROM [Account].[Cart] WITH (UPDLOCK, HOLDLOCK)', start);
  const countUses = checkout.indexOf('int couponUses = await db.StoreCouponUsages', start);
  const recordUsage = checkout.indexOf('db.StoreCouponUsages.Add(', start);
  assert.ok(couponLock > start && couponLock < cartLock && cartLock < countUses && countUses < recordUsage);
});
