import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCustomerSessionFilter } from '../src/services/orderService.js';

test('returns null when neither sessionId nor guestId is provided (never falls back to restaurant+table alone)', () => {
  assert.equal(buildCustomerSessionFilter({}), null);
  assert.equal(buildCustomerSessionFilter({ sessionId: '', guestId: '' }), null);
  assert.equal(buildCustomerSessionFilter({ sessionId: '   ', guestId: '   ' }), null);
});

test('uses strict sessionId filter when sessionId is provided', () => {
  assert.deepEqual(
    buildCustomerSessionFilter({ sessionId: 'ses_phone_a', guestId: 'gst_shared' }),
    { sessionId: 'ses_phone_a' }
  );
  assert.deepEqual(
    buildCustomerSessionFilter({ sessionId: '  ses_phone_b  ' }),
    { sessionId: 'ses_phone_b' }
  );
});

test('falls back to legacy guestId only for orders without a sessionId', () => {
  assert.deepEqual(
    buildCustomerSessionFilter({ sessionId: '', guestId: 'gst_legacy_1' }),
    { guestId: 'gst_legacy_1', sessionId: { $in: ['', null] } }
  );
});
