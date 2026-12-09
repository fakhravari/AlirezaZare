import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('payment start and verification lock the order before accessing payment attempts', () => {
  const service = readFileSync('Data/Infrastructure/Payments/PaymentService.cs', 'utf8');
  const start = service.indexOf('Task<PaymentStartResult> StartAsync');
  const verify = service.indexOf('Task<string> VerifyAsync');
  const startLock = service.indexOf('FROM [Store].[Order] WITH (UPDLOCK, HOLDLOCK)', start);
  const activeCheck = service.indexOf('var payments = db.StoreOrderPayments', start);
  assert.ok(startLock > start && startLock < activeCheck && activeCheck < verify);
  const activeRangeLock = service.indexOf('FROM [Store].[OrderPayment] WITH (UPDLOCK, HOLDLOCK) WHERE [IdOrder]', activeCheck);
  const attemptInsert = service.indexOf('db.StoreOrderPayments.Add(paymentAttempt)', activeCheck);
  assert.ok(activeRangeLock > activeCheck && attemptInsert > activeRangeLock && attemptInsert < verify);
  const statusGuard = service.indexOf('if (await payments.AnyAsync(x => x.GatewayRequestPending', activeCheck);
  assert.ok(statusGuard > activeCheck && statusGuard < attemptInsert);
  const verifyTransaction = service.indexOf('BeginTransactionAsync(IsolationLevel.Serializable', verify);
  const verifyOrderLock = service.indexOf('FROM [Store].[Order] WITH (UPDLOCK, HOLDLOCK)', verifyTransaction);
  const attemptLock = service.indexOf('FROM [Store].[OrderPayment] WITH (UPDLOCK, HOLDLOCK)', verifyTransaction);
  assert.ok(verifyTransaction > verify && verifyOrderLock > verifyTransaction && attemptLock > verifyOrderLock);
});
