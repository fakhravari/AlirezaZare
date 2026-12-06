import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('feedback and message filters use complete Tehran calendar days', async () => {
  const helper = await readFile('Admin/Infrastructure/AdminDateRange.cs', 'utf8');
  assert.match(helper, /FindSystemTimeZoneById\("Asia\/Tehran"\)/);
  assert.match(helper, /ConvertTimeToUtc\(date\.ToDateTime\(TimeOnly\.MinValue\), Tehran\)/);
  for (const name of ['StoreFeedbackApiController', 'StoreContactMessagesAdminApiController', 'StoreAccountMessagesAdminApiController']) {
    const source = await readFile(`Admin/Areas/Store/Controllers/Api/${name}.cs`, 'utf8');
    assert.match(source, /from == DateOnly\.MinValue \|\| to == DateOnly\.MaxValue/, name);
    assert.match(source, /AdminDateRange\.StartOfDayUtc\(from\.Value\)/, name);
    assert.match(source, /AdminDateRange\.StartOfDayUtc\(to\.Value\.AddDays\(1\)\)/, name);
  }
});

test('contact reply email status belongs to the current saved reply', async () => {
  const data = await readFile('Data/Infrastructure/Store/StoreContactMessageAdminData.cs', 'utf8');
  const controller = await readFile('Admin/Areas/Store/Controllers/Api/StoreContactMessagesAdminApiController.cs', 'utf8');
  const save = data.split('Task<ContactMessageAdminData?> SaveReplyAsync')[1].split('Task MarkReplyEmailSentAsync')[0];
  const mark = data.split('Task MarkReplyEmailSentAsync')[1];
  assert.match(save, /item\.ReplyEmailSentAtUtc = null/);
  assert.match(save, /TimeSpan\.TicksPerMillisecond/);
  assert.match(mark, /message\.RepliedAtUtc == repliedAtUtc && message\.AdminReply == reply/);
  assert.match(mark, /ExecuteUpdateAsync/);
  assert.match(controller, /MarkReplyEmailSentAsync\(item\.Id, item\.RepliedAtUtc!\.Value, item\.AdminReply!, ct\)/);
});
