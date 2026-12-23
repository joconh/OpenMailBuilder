import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countdownFrames, handleCountdown, parseCountdownQuery, renderFrame } from '../src/handler.mjs';

const NOW = Date.parse('2030-01-01T00:00:00Z');
const target = '2030-01-02T01:02:03Z';
const path = (query) => `/countdown.gif?${new URLSearchParams(query)}`;
const query = (style = {}, extra = {}) =>
  parseCountdownQuery(new URLSearchParams({ target, style: JSON.stringify(style), ...extra }));
const size = (response) => {
  const body = Buffer.from(response.body);
  return [body.readUInt16LE(6), body.readUInt16LE(8)];
};
const pixel = (frame, x, y) => [...frame.data.slice((y * frame.width + x) * 4, (y * frame.width + x) * 4 + 3)];

test('counts down one second per frame and ends with the completed state', () => {
  const frames = countdownFrames(query(), NOW);
  assert.equal(frames.length, 60);
  assert.deepEqual(frames[0], [1, 1, 2, 3]);
  assert.deepEqual(frames[4], [1, 1, 1, 59]);
  const last = query({}, { target: '2030-01-01T00:00:02Z', units: 'seconds' });
  assert.deepEqual(countdownFrames(last, NOW), [[2], [1], null]);
  assert.deepEqual(countdownFrames(last, NOW + 10_000), [null]);
});

test('returns an uncached GIF at twice the block width', () => {
  const response = handleCountdown(path({ target, style: JSON.stringify({ width: 500 }) }), NOW);
  assert.equal(response.status, 200);
  assert.equal(response.headers['Content-Type'], 'image/gif');
  assert.match(response.headers['Cache-Control'], /no-store/);
  assert.equal(Buffer.from(response.body).subarray(0, 6).toString(), 'GIF89a');
  assert.equal(size(response)[0], 1000);
  // Unchanged pixels are skipped, so a minute of frames stays small.
  assert.ok(response.body.length < 250_000, `${response.body.length} bytes`);
});

test('draws the boxes with the block colors, radius and alignment', () => {
  const style = {
    width: 600, align: 'left', backdrop: '#ffffff', cellBackgroundColor: '#ff0000',
    cellBorderColor: '#0000ff', cellBorderRadius: 0, cellGap: 8,
  };
  const frame = renderFrame(query(style, { units: 'days' }), [1]);
  assert.deepEqual(pixel(frame, 2, frame.height / 2), [255, 255, 255]); // half the gap
  assert.deepEqual(pixel(frame, 8, frame.height / 2), [0, 0, 255]); // border
  assert.deepEqual(pixel(frame, 14, 6), [255, 0, 0]); // box
  assert.deepEqual(pixel(frame, frame.width - 3, frame.height / 2), [255, 255, 255]);
});

test('uses your labels, can hide them, and shows the completed message', () => {
  const draw = (style, values = [1]) => Buffer.from(renderFrame(query(style, { units: 'days' }), values).data);
  assert.ok(!draw({ labels: ['Días'] }).equals(draw({ labels: ['Days'] })));
  assert.ok(draw({ showLabels: false }).length < draw({}).length);
  assert.ok(!draw({ completedText: 'Se acabó' }, null).equals(draw({ completedText: 'Over' }, null)));
});

test('wraps boxes that do not fit, like the editor', () => {
  const tall = handleCountdown(path({ target, style: JSON.stringify({ width: 200 }) }), NOW);
  const wide = handleCountdown(path({ target, style: JSON.stringify({ width: 600 }) }), NOW);
  assert.ok(size(tall)[1] > size(wide)[1]);
});

test('clamps hostile style values and rejects bad requests', () => {
  const clamped = query({
    width: 1e9, fontSize: 1e9, cellPadding: -5, color: 'url(x)', fontFamily: 'a;b{}',
    labels: ['x'.repeat(500)], completedText: 'y'.repeat(1000), align: 'up',
  });
  assert.equal(clamped.style.width, 900);
  assert.equal(clamped.style.fontSize, 96);
  assert.equal(clamped.style.cellPadding, 0);
  assert.equal(clamped.style.color, '#1e293b');
  assert.equal(clamped.style.fontFamily, 'Arial, sans-serif');
  assert.equal(clamped.style.align, 'center');
  assert.ok(clamped.style.labels[0].length <= 30);
  assert.ok(clamped.style.completedText.length <= 200);
  for (const bad of [{}, { target: 'soon' }, { target, units: 'weeks' }, { target, style: '{' }, { target, style: 'x'.repeat(5000) }]) {
    assert.equal(handleCountdown(path(bad), NOW).status, 400, JSON.stringify(bad).slice(0, 60));
  }
  assert.equal(handleCountdown('/other', NOW).status, 404);
});
