let snapshot = null;
const liveStatsUrl = 'https://raw.githubusercontent.com/Wal-N/hkid-web/refs/heads/usage-stats/stats.json';

export function parseStats(data) {
  if (!data) return null;
  const { visitors, generated, through } = data;
  if (![visitors, generated].every(value => Number.isSafeInteger(value) && value >= 0)) return null;
  if (typeof through !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(through)) return null;
  const date = new Date(through + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== through) return null;
  return { visitors, generated, through };
}

export function renderStats(locale) {
  const english = locale === 'en';
  const visitorsLabel = document.getElementById('stats-visitors');
  const generatedLabel = document.getElementById('stats-generated');
  const number = new Intl.NumberFormat(locale);
  const visitors = snapshot ? number.format(snapshot.visitors) : '—';
  const generated = snapshot ? number.format(snapshot.generated) : '—';
  visitorsLabel.textContent = english ? `Visitors: ${visitors}` : `累計訪客 ${visitors} 人`;
  generatedLabel.textContent = english ? `HKIDs generated: ${generated}` : `已生成 ${generated} 筆 HKID`;

  if (!snapshot) return;
  const delayNotice = english
    ? 'Google Analytics takes time to process data, so these totals may not yet include recent activity.'
    : 'Google Analytics 處理數據需時，最近的統計數據可能尚未計入。';
  visitorsLabel.title = delayNotice;
  generatedLabel.title = delayNotice;
}

async function fetchStats(url, mode) {
  try {
    const response = await fetch(url, {
      mode, credentials: 'omit', cache: 'no-cache', referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout?.(5000),
    });
    return response.ok ? parseStats(await response.json()) : null;
  } catch {
    return null;
  }
}

export async function loadStats() {
  const fallback = fetchStats(new URL('./stats.json', import.meta.url), 'same-origin');
  const onPublicSite = location.origin === 'https://wal-n.github.io' && location.pathname.startsWith('/hkid-web/');
  const [published, live] = await Promise.all([
    fallback,
    onPublicSite ? fetchStats(liveStatsUrl, 'cors') : null,
  ]);
  // On the same date GA4 can revise counts in either direction.
  const latest = live && (!published || live.through >= published.through) ? live : published;
  if (!latest) return;
  snapshot = latest;
  renderStats(document.documentElement.lang);
}
