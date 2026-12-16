import '../docs/example.js';
import '../local/insights.js';
import '../local/usage.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import '../local/parser.js';
import '../local/stats.js';

test('local import is replace-on-success, cancelable, and clears on reset', async () => {
  const callbacks = {};
  let view, state;
  // Test the file boundary without a browser or any on-disk session data.
  globalThis.window = {
    addEventListener(key, fn) { callbacks[key] = fn; },
    renderReport(report, demo, years) { view = { report, demo, years }; },
    loadState(s) { state = s; },
    scrollTo() {}, showImport() {}, closeImport() {}, toast() {}
  };
  globalThis.document = { querySelector: () => null };
  await import('../local/app.js');
  const { CW } = window;
  const row = (year, content = 'test') => JSON.stringify({
    role: 'user', timestamp: year + '-05-22T14:59:59', content
  });
  const file = (body, name = 'input.jsonl') => new File([body], name);
  const drop = (...files) => callbacks.drop({
    preventDefault() {}, dataTransfer: { types: ['Files'], items: [], files }
  });
  async function settle() {
    for (let i = 0; state?.busy && i < 2000; i++) await new Promise(r => setTimeout(r,5));
    assert.equal(state.busy, false);
  }

  assert.ok(view.demo);
  drop(file('nothing'));
  await settle();
  assert.ok(state.error && view.demo);
  drop(file([row(2025),row(2024),row(2024)].join('\n')));
  await settle();
  assert.deepEqual(view.years, [2025, 2024]);
  assert.equal(view.report.total, 1);
  CW.year(2024);
  assert.equal(view.report.year, 2024);
  drop(file(row(2026)), file('incomplete', 'conversations.json'));
  await settle();
  assert.ok(state.error);
  assert.equal(view.report.year, 2024);
  drop(file(row(2026)));
  CW.cancel();
  await settle();
  assert.equal(view.report.year, 2024);
  drop(file(row(2026, 'x'.repeat(400000))));
  await settle();
  assert.equal(view.report.year, 2026);
  CW.reset();
  assert.ok(view.demo);
});
