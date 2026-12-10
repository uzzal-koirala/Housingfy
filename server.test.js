import test from 'node:test';
import assert from 'node:assert';
import { validateEnquiry, validateSurvey, validateChat } from './server.js';

const good = { name: 'Jane Smith', email: 'jane@example.com', intent: 'Buy land', phone: '9800000000', area: 'Lalitpur' };

test('validateEnquiry accepts a complete enquiry and trims it', () => {
  assert.deepEqual(validateEnquiry(good).errors, {});
  assert.equal(validateEnquiry({ ...good, name: '  Jane  ' }).value.name, 'Jane');
});

test('validateEnquiry rejects bad or missing fields', () => {
  assert.ok(validateEnquiry({ ...good, email: 'nope' }).errors.email);
  assert.ok(validateEnquiry({ ...good, intent: 'Something else' }).errors.intent);
  assert.ok(validateEnquiry({ ...good, phone: 'abc' }).errors.phone);
  assert.ok(validateEnquiry({}).errors.name);
});


const survey = {
  intent: 'sell', landType: 'Agricultural', district: 'Chitwan', area: 'Bharatpur',
  size: '1–5 ropani', budget: 'Rs. 1–3 crore', timeline: 'Within 3 months',
  name: 'Sita Shrestha', phone: '9800000000', email: '',
};

test('validateSurvey accepts a complete survey with optional fields empty', () => {
  assert.deepEqual(validateSurvey(survey).errors, {});
});

test('validateSurvey rejects unknown choices and bad contact details', () => {
  assert.ok(validateSurvey({ ...survey, intent: 'rent' }).errors.intent);
  assert.ok(validateSurvey({ ...survey, district: 'Mars' }).errors.district);
  assert.ok(validateSurvey({ ...survey, phone: 'x' }).errors.phone);
  assert.ok(validateSurvey({ ...survey, email: 'nope' }).errors.email);
});

test('validateChat accepts an alternating conversation ending with the user', () => {
  const ok = validateChat({ messages: [{ role: 'user', content: ' Hi ' }, { role: 'assistant', content: 'Namaste' }, { role: 'user', content: 'Plots in Lalitpur?' }] });
  assert.equal(ok.error, undefined);
  assert.equal(ok.value[0].content, 'Hi');
});

test('validateChat rejects bad shapes', () => {
  assert.ok(validateChat({}).error);
  assert.ok(validateChat({ messages: [{ role: 'assistant', content: 'x' }] }).error);
  assert.ok(validateChat({ messages: [{ role: 'user', content: '' }] }).error);
  assert.ok(validateChat({ messages: [{ role: 'user', content: 'x'.repeat(4001) }] }).error);
  assert.ok(validateChat({ messages: [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }] }).error);
});
