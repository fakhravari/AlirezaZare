import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('payment start and verification lock the order before accessing payment attempts', () => {
  const service = readFileSync('Data/Infrastructure/Payments/PaymentService.cs', 'utf8');
  const start = service.indexOf('Task<PaymentStartResult> StartAsync');
  const verify = service.indexOf('Task<string> VerifyAsync');
  const startLock = service.indexOf('FROM [Store].[Order] WITH (UPDLOCK, HOLDLOCK)', start);
  const activeCheck = service.indexOf('bool active = await db.StorePaymentAttempts', start);
  assert.ok(startLock > start && startLock < activeCheck && activeCheck < verify);
  const verifyTransaction = service.indexOf('BeginTransactionAsync(IsolationLevel.Serializable', verify);
  const verifyOrderLock = service.indexOf('FROM [Store].[Order] WITH (UPDLOCK, HOLDLOCK)', verifyTransaction);
  const attemptLock = service.indexOf('FROM [Store].[PaymentAttempt] WITH (UPDLOCK, HOLDLOCK)', verifyTransaction);
  assert.ok(verifyTransaction > verify && verifyOrderLock > verifyTransaction && attemptLock > verifyOrderLock);
});
