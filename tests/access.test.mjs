import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const testPin = '123456';
const testDigest = createHash('sha256').update(testPin).digest('hex');
const source = readFileSync(new URL('../dist/access.js', import.meta.url), 'utf8')
  .replace(/const pinDigest = '[a-f0-9]{64}'/, `const pinDigest = '${testDigest}'`);
const day = 24 * 60 * 60 * 1000;

function openPage(storage, clock) {
  const attributes = new Map();
  const events = {};
  const input = {
    value: '',
    addEventListener(name, listener) { events[name] = listener; },
    setAttribute(name, value) { attributes.set(name, value); },
    removeAttribute(name) { attributes.delete(name); },
    focus() {}
  };
  const screen = { hidden: false };
  const status = { textContent: '' };
  const nodes = {
    'study-access': screen,
    'access-pin': input,
    'access-status': status,
    'access-form': { querySelectorAll: () => [], addEventListener() {} },
    main: { focus() {} }
  };
  const body = {
    locked: true,
    setAttribute() { this.locked = true; },
    removeAttribute() { this.locked = false; }
  };
  runInNewContext(source, {
    Date: { now: () => clock.now },
    TextEncoder,
    crypto: webcrypto,
    localStorage: storage,
    document: { body, getElementById: id => nodes[id], querySelectorAll: () => [] },
    window: { addEventListener(name, listener) { events[name] = listener; } }
  });
  return { body, status, attributes, events, input };
}

test('successful PIN entry expires after 24 hours and reopening does not extend it', async () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  const clock = { now: Date.UTC(2026, 11, 15, 10) };
  const original = openPage(storage, clock);
  original.input.value = '000000';
  await original.events.input();
  assert.match(original.status.textContent, /맞지 않아요/);
  assert.equal(original.body.locked, true);
  assert.equal(data.size, 0);

  original.input.value = testPin;
  await original.events.input();
  assert.equal(original.body.locked, false);
  assert.deepEqual([...data.values()], [String(clock.now + day)]);
  clock.now += day - 1;
  assert.equal(openPage(storage, clock).body.locked, false);
  clock.now += 1;
  assert.equal(openPage(storage, clock).body.locked, true);
  original.events.pageshow({ persisted: true });
  assert.equal(original.body.locked, true);
});

test('PIN entry still unlocks the current page when browser storage is blocked', async () => {
  const blocked = () => { throw new Error('Storage disabled'); };
  const page = openPage({ getItem: blocked, setItem: blocked }, { now: Date.now() });
  assert.equal(page.body.locked, true);
  page.input.value = testPin;
  await page.events.input();
  assert.equal(page.body.locked, false);
});
