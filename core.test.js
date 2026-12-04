import test from 'node:test';
import assert from 'node:assert/strict';
import { createApplication, validateApplication, validateState, emptyState, demoState, normalizeUrl, getStats, isFollowUpDue, filterApplications, exportCsv } from './core.js';

const today = '2026-12-04';
const app = (fields = {}) => createApplication({ company: 'Example Company', role: 'Developer', ...fields });

test('starts empty and supplies unique IDs plus timestamps for new applications', () => {
  assert.deepEqual(emptyState(), { version: 1, applications: [] });
  const first = app();
  assert.equal(first.status, 'Wishlist');
  assert.equal(first.workMode, 'Unspecified');
  assert.notEqual(first.id, app().id);
  assert.equal(first.createdAt, first.updatedAt);
  assert.equal(first.followUpDate, '');
  assert.equal(validateApplication({ ...first, company: '  Example  ' }).company, 'Example');
});

test('counts active applications and stops follow-ups for closed or offered applications', () => {
  const apps = ['Wishlist', 'Applied', 'Interview', 'Offer', 'Rejected', 'Withdrawn'].map((status) => app({ status, followUpDate: today }));
  assert.deepEqual(getStats(apps, today), { total: 6, active: 2, interviews: 1, offers: 1, followUps: 2 });
  assert.equal(isFollowUpDue(apps[0], today), false);
  assert.equal(isFollowUpDue(apps[1], today), true);
  assert.equal(isFollowUpDue({ ...apps[1], followUpDate: '2026-12-05' }, today), false);
  assert.equal(isFollowUpDue({ ...apps[1], followUpDate: '' }, today), false);
  assert.equal(isFollowUpDue({ ...apps[1], status: 'Rejected' }, today), false);
});

test('combines search, status, work mode and due-only filters without mutating input', () => {
  const apps = [app({ company: 'Zenith', status: 'Applied', workMode: 'Remote', notes: 'React role', followUpDate: '2026-12-03' }), app({ company: 'Alpha', status: 'Interview', workMode: 'Hybrid' }), app({ company: 'Other', status: 'Applied', workMode: 'Remote', followUpDate: '2026-12-05' })];
  const original = apps.slice();
  assert.deepEqual(filterApplications(apps, { query: 'REACT', status: 'Applied', workMode: 'Remote', dueOnly: true }, today).map((a) => a.company), ['Zenith']);
  assert.deepEqual(filterApplications(apps, { status: 'All', workMode: 'All', sort: 'company' }, today).map((a) => a.company), ['Alpha', 'Other', 'Zenith']);
  assert.deepEqual(apps, original);
});

test('sorts follow-up dates and applied dates with empty dates last', () => {
  const apps = [app({ company: 'Blank' }), app({ company: 'New', followUpDate: '2026-12-10', appliedDate: '2026-12-03' }), app({ company: 'Old', followUpDate: '2026-12-01', appliedDate: '2026-11-02' })];
  assert.deepEqual(filterApplications(apps, { sort: 'followUp' }, today).map((a) => a.company), ['Old', 'New', 'Blank']);
  assert.deepEqual(filterApplications(apps, { sort: 'appliedDate' }, today).map((a) => a.company), ['New', 'Old', 'Blank']);
});

test('validates backup schema, caps, required fields, enums, IDs and duplicate IDs', () => {
  const first = app();
  assert.deepEqual(validateState({ version: 1, applications: [first] }), { version: 1, applications: [first] });
  for (const malformed of [null, [], { version: 2, applications: [] }, { version: 1, applications: {} }, { version: 1, applications: [first, first] }, { version: 1, applications: Array(2001).fill(first) }]) assert.throws(() => validateState(malformed));
  for (const fields of [{ company: '' }, { role: ' ' }, { status: 'Hired' }, { workMode: 'Maybe' }, { salary: 123 }, { notes: 'a'.repeat(10001) }, { id: '__proto__!' }, { createdAt: 'yesterday' }]) assert.throws(() => validateApplication({ ...first, ...fields }));
});

test('uses actual calendar dates and rejects impossible dates', () => {
  const first = app();
  assert.equal(validateApplication({ ...first, appliedDate: '2024-02-29' }).appliedDate, '2024-02-29');
  for (const date of ['2026-02-29', '2026-04-31', '2026-13-01', '12/04/2026', '1800-01-01', '2200-01-01']) assert.throws(() => validateApplication({ ...first, appliedDate: date }));
});

test('normalizes ordinary links while rejecting executable schemes and disguised unsafe URLs', () => {
  assert.equal(normalizeUrl('example.com/jobs/1'), 'https://example.com/jobs/1');
  assert.equal(normalizeUrl('http://localhost:3000/job'), 'http://localhost:3000/job');
  assert.equal(normalizeUrl(''), '');
  for (const url of ['javascript:alert(1)', 'data:text/html,test', 'file:///tmp/test', 'https://user:pass@example.com', 'https://example.com/a b', 'java\nscript:alert(1)', 'https:\\evil.test']) assert.throws(() => normalizeUrl(url));
});

test('keeps script-like notes as plain data and drops unrecognized backup keys', () => {
  const first = app({ notes: '<img src=x onerror=alert(1)>' });
  const backup = JSON.parse(JSON.stringify({ version: 1, applications: [first], ignored: 'extra' }));
  assert.equal(validateState(backup).applications[0].notes, first.notes);
  assert.equal(Object.hasOwn(validateState(backup), 'ignored'), false);
});

test('CSV quotes embedded quotes, commas and newlines and neutralizes spreadsheet formulas', () => {
  const exported = exportCsv([app({ company: '=HYPERLINK("https://evil.test")', role: 'A, B', contact: '+12345', salary: '@SUM(1)', notes: 'line 1\nline "2"' })]);
  assert.ok(exported.startsWith('\uFEFF"Company","Role"'));
  assert.ok(exported.includes('"\'=HYPERLINK(""https://evil.test"")"'));
  assert.ok(exported.includes('"A, B"'));
  assert.ok(exported.includes('"\'+12345"'));
  assert.ok(exported.includes('"\'@SUM(1)"'));
  assert.ok(exported.includes('"line 1\nline ""2"""'));
  assert.ok(exported.endsWith('\r\n'));
  const prefixed = exportCsv([{ ...app(), company: ' \t=1+1', notes: '\n-2+3' }]);
  assert.ok(prefixed.includes('"\' \t=1+1"'));
  assert.ok(prefixed.includes('"\'\n-2+3"'));
});

test('demo records are valid and explicitly fictional', () => {
  const state = demoState();
  assert.equal(state.applications.length, 4);
  assert.ok(state.applications.every((a) => a.company.includes('(example)') && a.notes.startsWith('Fictional example.')));
  assert.deepEqual(validateState(state), state);
});
