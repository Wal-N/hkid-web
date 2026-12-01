import assert from 'node:assert/strict';
import test from 'node:test';

const liveUrl = 'https://raw.githubusercontent.com/Wal-N/hkid-web/refs/heads/usage-stats/stats.json';
const published = { visitors: 8, generated: 100, through: '2026-12-01' };

test('the footer prefers current public statistics and falls back to its built snapshot', async t => {
  const originalLocation = Object.getOwnPropertyDescriptor(globalThis, 'location');
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  t.after(() => {
    if (originalLocation) Object.defineProperty(globalThis, 'location', originalLocation);
    else delete globalThis.location;
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument);
    else delete globalThis.document;
  });

  const cases = [
    ['accepts same-day revisions, including zero totals', { visitors: 0, generated: 2, through: published.through }, [0, 2], true],
    ['ignores an older CDN snapshot', { visitors: 1, generated: 2, through: '2026-11-30' }, [8, 100], true],
    ['ignores an invalid response', { visitors: -1, generated: 2, through: published.through }, [8, 100], true],
    ['uses the built snapshot when the network request fails', null, [8, 100], true],
    ['reads only the built snapshot in a local preview', null, [8, 100], false],
  ];
  for (const [name, live, [visitors, generated], production] of cases) {
    await t.test(name, async t => {
      const labels = { 'stats-visitors': {}, 'stats-generated': {} };
      globalThis.location = new URL(production ? 'https://wal-n.github.io/hkid-web/zh-hk/' : 'http://localhost:4173/hkid-web/');
      globalThis.document = {
        documentElement: { lang: production ? 'zh-HK' : 'en' },
        getElementById: id => labels[id],
      };
      const fetch = t.mock.method(globalThis, 'fetch', async url => {
        if (String(url) !== liveUrl) return Response.json(published);
        if (!live) throw new Error('Network request failed');
        return Response.json(live);
      });
      const { loadStats } = await import('../stats.js');
      await loadStats();
      assert.equal(labels['stats-visitors'].textContent, production ? `累計訪客 ${visitors} 人` : `Visitors: ${visitors}`);
      assert.equal(labels['stats-generated'].textContent, production ? `已生成 ${generated} 筆 HKID` : `HKIDs generated: ${generated}`);
      const requests = fetch.mock.calls.map(call => call.arguments);
      assert.equal(requests.length, production ? 2 : 1);
      assert.equal(requests[0][0].pathname.endsWith('/stats.json'), true);
      assert.equal(requests[0][1].mode, 'same-origin');
      if (production) {
        const [url, options] = requests[1];
        assert.equal(String(url), liveUrl);
        assert.equal(options.mode, 'cors');
        assert.equal(options.credentials, 'omit');
        assert.equal(options.referrerPolicy, 'no-referrer');
      }
    });
  }
});
