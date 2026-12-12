import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { existsSync } from 'node:fs';
import { chromium } from '@playwright/test';

test('payment start and verification lock the order before accessing payment attempts', () => {
  const service = readFileSync('Data/Infrastructure/Payments/PaymentService.cs', 'utf8');
  const start = service.indexOf('Task<PaymentStartResult> StartAsync');
  const verify = service.indexOf('Task<string> VerifyAsync');
  const startLock = service.indexOf('FROM [Store].[Order] WITH (UPDLOCK, HOLDLOCK)', start);
  const activeCheck = service.indexOf('var payments = OrderPaymentLocks.ForOrder(db, orderId)', start);
  assert.ok(startLock > start && startLock < activeCheck && activeCheck < verify);
  const activeRangeLock = activeCheck;
  const attemptInsert = service.indexOf('db.StoreOrderPayments.Add(paymentAttempt)', activeCheck);
  assert.ok(attemptInsert > activeRangeLock && attemptInsert < verify);
  const locks = readFileSync('Data/Infrastructure/Store/OrderPaymentLocks.cs', 'utf8');
  const orderLocks = readFileSync('Data/Infrastructure/Store/StoreOrderLocks.cs', 'utf8');
  const admin = readFileSync('Data/Infrastructure/Store/StoreOrdersAdminData.cs', 'utf8');
  assert.match(locks, /FROM \[Store\]\.\[OrderPayment\] WITH \(UPDLOCK, HOLDLOCK\) WHERE \[IdOrder\] = \{orderId\}/);
  assert.match(orderLocks, /FROM \[Store\]\.\[Order\] WITH \(UPDLOCK, HOLDLOCK\) WHERE \[Id\] = \{id\}/);
  assert.equal((admin.match(/OrderPaymentLocks\.ForOrder\(db, id\)/g) || []).length, 2);
  assert.equal((admin.match(/StoreOrderLocks\.ForUpdate\(db, id\)/g) || []).length, 2);
  const statusGuard = service.indexOf('if (await payments.AnyAsync(x => x.IdTransaction != null', activeCheck);
  assert.ok(statusGuard > activeCheck && statusGuard < attemptInsert);
  assert.ok(service.includes('paymentAttempt.IdRequest = idRequest'));
  assert.ok(service.includes('x.IdRequest == idRequest && x.IdTransaction == pendingReference'));
  const verifyTransaction = service.indexOf('BeginTransactionAsync(IsolationLevel.Serializable', verify);
  const verifyOrderLock = service.indexOf('StoreOrderLocks.ForUpdate(db, attempt.IdOrder)', verifyTransaction);
  const attemptLock = service.indexOf('FROM [Store].[OrderPayment] WITH (UPDLOCK, HOLDLOCK)', verifyTransaction);
  assert.ok(verifyTransaction > verify && verifyOrderLock > verifyTransaction && attemptLock > verifyOrderLock);
});

test('payment start sends a client-generated request identifier', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('https://example.test/**', async route => {
    const request = route.request();
    if (request.url().endsWith('/api/payment/token')) return route.fulfill({json: {token: 'test-token'}});
    if (request.url().endsWith('/api/payment/orders/7/start')) return route.fulfill({json: {redirectUrl: 'https://gateway.example/pay'}});
    return route.fulfill({contentType: 'text/html', body: ''});
  });
  await page.goto('https://example.test/');
  await page.addScriptTag({path: 'Shop/wwwroot/shop/js/core/storage.js'});
  await page.addScriptTag({path: 'Shop/wwwroot/shop/js/store/cart.js'});
  await page.addScriptTag({path: 'Shop/wwwroot/shop/js/core/ui-core.js'});
  const requestPromise = page.waitForRequest(request => request.url().endsWith('/api/payment/orders/7/start'));
  assert.equal(await page.evaluate(() => window.HNUI.payment.start(7)), 'https://gateway.example/pay');
  const request = await requestPromise;
  assert.match(request.postDataJSON().idRequest, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  assert.equal(request.headers().requestverificationtoken, 'test-token');
});

test('coupon capacity is checked under the coupon lock before payment confirmation', () => {
  const service = readFileSync('Data/Infrastructure/Payments/PaymentService.cs', 'utf8');
  const manual = readFileSync('Data/Infrastructure/Store/StoreOrdersAdminData.cs', 'utf8');
  const usage = readFileSync('Data/Infrastructure/Store/CouponPaymentUsage.cs', 'utf8');
  const verify = service.indexOf('Task<string> VerifyAsync');
  const couponLock = service.indexOf('CouponPaymentUsage.LockAsync', verify);
  const orderLock = service.indexOf('StoreOrderLocks.ForUpdate(db, attempt.IdOrder)', verify);
  const capacity = service.indexOf('CouponPaymentUsage.PaidOrders(db).CountAsync', orderLock);
  const gatewayVerify = service.indexOf('gateway.VerifyAsync', capacity);
  const paid = service.indexOf('locked.IdStatus = OrderPaymentStatus.Paid', capacity);
  assert.ok(couponLock > verify && couponLock < orderLock && orderLock < capacity && capacity < gatewayVerify && gatewayVerify < paid);
  assert.ok(service.indexOf('subtotal != order.SubtotalAmount', orderLock) < gatewayVerify);
  assert.ok(service.indexOf('order.SubtotalAmount - order.CouponDiscountAmount != order.TotalAmount', orderLock) < gatewayVerify);
  assert.match(service, /CouponPaymentUsage\.IsEligible\(coupon, order\.IdProfile/);
  assert.match(service, /return await RejectAsync\("precheck-coupon-limit-reached"/);
  assert.match(service, /return await RejectAsync\("precheck-coupon-unavailable"/);
  assert.ok(manual.indexOf('CouponPaymentUsage.LockAsync') < manual.indexOf('StoreOrderLocks.ForUpdate(db, id)'));
  assert.match(manual, /CouponPaymentUsage\.IsEligible\(coupon, order\.IdProfile/);
  assert.match(manual, /return couponResult/);
  assert.match(usage, /coupon\.Enabled && coupon\.ExpiresOn >= today && \(!coupon\.IdProfile\.HasValue \|\| coupon\.IdProfile == profileId\)/);
  assert.match(usage, /payment\.StatusReference\.NameEn == StoreOrderStatusNames\.PaymentConfirmed/);
  assert.match(usage, /payment\.Amount == order\.TotalAmount/);
});
