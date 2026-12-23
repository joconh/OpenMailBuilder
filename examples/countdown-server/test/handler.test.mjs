import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countdownFrames, handleCountdown, parseCountdownQuery } from '../src/handler.mjs';

const NOW = Date.parse('2030-01-01T00:00:00Z');
const path = (query) => `/countdown.gif?${new URLSearchParams(query)}`;
const target = '2030-01-02T01:02:03Z';

test('counts down one second per frame', () => {
  const query = parseCountdownQuery(new URLSearchParams({ target }));
  const frames = countdownFrames(query, NOW);
  assert.equal(frames.length, 60);
  assert.deepEqual(frames[0], [1, 1, 2, 3]);
  assert.deepEqual(frames[4], [1, 1, 1, 59]);
});

test('stops at zero', () => {
  const query = parseCountdownQuery(new URLSearchParams({ target: '2030-01-01T00:00:02Z', units: 'seconds' }));
  assert.deepEqual(countdownFrames(query, NOW), [[2], [1], [0]]);
  assert.deepEqual(countdownFrames(query, NOW + 10_000), [[0]]);
});

test('returns an uncached GIF sized to the units', () => {
  const response = handleCountdown(path({ target, units: 'hours,minutes', color: '#0f766e', background: '' }), NOW);
  assert.equal(response.status, 200);
  assert.equal(response.headers['Content-Type'], 'image/gif');
  assert.match(response.headers['Cache-Control'], /no-store/);
  const body = Buffer.from(response.body);
  assert.equal(body.subarray(0, 6).toString(), 'GIF89a');
  assert.ok(body.readUInt16LE(6) < body.length);
  const four = Buffer.from(handleCountdown(path({ target }), NOW).body);
  assert.ok(four.readUInt16LE(6) > body.readUInt16LE(6));
});

test('accepts the address the editor produces', () => {
  const query = parseCountdownQuery(
    new URLSearchParams(
      'target=2030-12-31T23%3A59%3A00.000Z&units=days%2Chours%2Cminutes%2Cseconds&color=%231e293b&labelColor=%2364748b&background=%23f1f5f9',
    ),
  );
  assert.deepEqual(query.background, [241, 245, 249]);
  assert.deepEqual(query.labelColor, [100, 116, 139]);
  // Short, rgb() and named-transparent colors also work.
  const other = parseCountdownQuery(new URLSearchParams({ target, color: '#fff', labelColor: 'rgb(1, 2, 3)', background: 'transparent' }));
  assert.deepEqual([other.color, other.labelColor, other.background], [[255, 255, 255], [1, 2, 3], null]);
});

test('rejects bad input', () => {
  for (const query of [
    {},
    { target: 'soon' },
    { target: `2030-01-01T00:00:00Z${' '.repeat(80)}` },
    { target, units: 'weeks' },
    { target, color: 'url(x)' },
    { target: '+200000-01-01T00:00:00Z' },
  ]) {
    assert.equal(handleCountdown(path(query), NOW).status, 400, JSON.stringify(query));
  }
  assert.equal(handleCountdown('/other', NOW).status, 404);
});
