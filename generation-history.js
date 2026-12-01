import { addGeneration, clearGenerations, listGenerations } from './generation-history-store.js?v=site';

const fields = [
  'number', 'chineseName', 'englishName', 'birthDate', 'sex', 'commercialCodes',
  'symbols', 'firstRegistration', 'registrationDate',
];
const pageSize = 20;
const maxVisibleEntries = 100;
const messages = {
  en: {
    title: 'Generation history',
    storageNote: 'Samples are saved in this browser. Clearing this site’s data also clears the history.',
    downloadCsv: 'Download CSV', downloadXlsx: 'Download Excel (.xlsx)',
    clear: 'Clear all history', more: 'Show more',
    limitNote: `Showing the latest ${maxVisibleEntries} samples. Download the full history to see older samples.`,
    goToDownloads: 'Go to downloads',
    clearTitle: 'Clear all generation history?', cancel: 'Cancel', confirmClear: 'Clear history',
    count: formatted => `(${formatted})`,
    clearDescription: (count, formatted) => count === 1
      ? 'This will remove 1 saved sample from this browser.'
      : `This will remove ${formatted} saved samples from this browser.`,
    empty: 'No saved samples yet.',
    loading: 'Loading history…', loadFailed: 'Couldn’t load the generation history.',
    saveFailed: 'A generated sample couldn’t be saved in this browser.',
    clearFailed: 'Couldn’t clear the history. Try again.',
    preparing: 'Preparing download…', downloadFailed: 'Couldn’t prepare the download. Try again.',
    generatedAt: 'Generated at (UTC)', summaryZh: 'Holder summary (Traditional Chinese)',
    summaryEn: 'Holder summary (English)',
  },
  'zh-HK': {
    title: '生成歷史',
    storageNote: '樣本儲存在此瀏覽器。清除本網站的資料時，生成歷史也會一併清除。',
    downloadCsv: '下載 CSV', downloadXlsx: '下載 Excel (.xlsx)',
    clear: '清除全部歷史', more: '顯示更多',
    limitNote: `已顯示最新 ${maxVisibleEntries} 筆樣本。下載完整歷史即可查看較早的樣本。`,
    goToDownloads: '前往下載',
    clearTitle: '清除全部生成歷史？', cancel: '取消', confirmClear: '清除歷史',
    count: formatted => `（${formatted} 筆）`,
    clearDescription: (_count, formatted) => `這會移除此瀏覽器內已儲存的 ${formatted} 筆樣本。`,
    empty: '暫無已儲存的樣本。',
    loading: '正在載入生成歷史…', loadFailed: '未能載入生成歷史。',
    saveFailed: '有生成樣本未能儲存於此瀏覽器。',
    clearFailed: '未能清除歷史，請再試。',
    preparing: '正在準備下載…', downloadFailed: '未能準備下載，請再試。',
    generatedAt: '生成時間（UTC）', summaryZh: '持有人摘要（繁體中文）',
    summaryEn: '持有人摘要（英文）',
  },
};

function createEntry({ id, generatedAt, card }) {
  const item = document.createElement('li');
  item.dataset.entryId = id;
  const details = document.createElement('details');
  details.className = 'history-entry';
  const heading = document.createElement('summary');
  const time = document.createElement('time');
  time.dateTime = generatedAt;
  const number = document.createElement('strong');
  const numberValue = document.createElement('span');
  numberValue.setAttribute('data-nosnippet', '');
  numberValue.textContent = card.number;
  number.append(numberValue);
  const names = document.createElement('span');
  names.setAttribute('data-nosnippet', '');
  names.textContent = `${card.chineseName} · ${card.englishName}`;
  heading.append(time, number, names);
  const descriptions = document.createElement('dl');
  for (const name of [...fields, 'summary']) {
    const group = document.createElement('div');
    group.setAttribute('data-nosnippet', '');
    const label = document.createElement('dt');
    label.dataset.historyField = name;
    const value = document.createElement('dd');
    if (name !== 'summary') value.textContent = card[name];
    group.append(label, value);
    descriptions.append(group);
  }
  const content = document.createElement('div');
  content.className = 'history-entry-content';
  content.append(descriptions);
  details.append(heading, content);
  item.append(details);
  return item;
}

export function initGenerationHistory({ locale: initialLocale, fieldLabel, motionAllowed }) {
  const byId = id => document.getElementById(id);
  const history = byId('generation-history');
  const body = byId('history-body');
  const countLabel = byId('history-count');
  const list = byId('history-entries');
  const status = byId('history-status');
  const saveStatus = byId('history-save-status');
  const csv = byId('history-download-csv');
  const xlsx = byId('history-download-xlsx');
  const clear = byId('history-clear');
  const more = byId('history-more');
  const limitNotice = byId('history-limit');
  const goToDownloads = byId('history-jump-to-download');
  const dialog = byId('history-clear-dialog');
  const description = byId('history-clear-description');
  const staticLabels = [...document.querySelectorAll('[data-history-i18n]')];
  let channel;
  try {
    if (typeof BroadcastChannel === 'function') channel = new BroadcastChannel('hkid-web-generation-history');
  } catch {
    // Browser storage settings can block cross-tab messaging.
  }
  const rowReveals = new Set();

  let locale = initialLocale;
  let count;
  let entries = [];
  let visibleCount = pageSize;
  let loadingMore = false;
  let refreshSequence = 0;
  let loadFailed = false;
  let saveFailed = false;
  let actionStatus;
  let actionPending = false;

  function renderStatus() {
    const t = messages[locale];
    const formattedCount = new Intl.NumberFormat(locale).format(count ?? 0);
    countLabel.textContent = count === undefined || loadFailed ? '' : t.count(formattedCount);
    description.textContent = t.clearDescription(count, formattedCount);
    const historyStatus = loadFailed ? 'loadFailed' : count === undefined ? 'loading' : count === 0 ? 'empty' : undefined;
    status.textContent = t[actionStatus ?? historyStatus] ?? '';
    saveStatus.textContent = saveFailed ? t.saveFailed : '';
    for (const button of [csv, xlsx, clear]) {
      button.disabled = !count || loadFailed;
      if (actionPending) button.setAttribute('aria-disabled', 'true');
      else button.removeAttribute('aria-disabled');
    }
  }

  function renderEntries(previousOldestId) {
    const focusedRow = document.activeElement?.closest('#history-entries > li');
    const existing = new Map([...list.children].map(item => [Number(item.dataset.entryId), item]));
    const olderRows = [];
    const formatDate = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'medium' });
    let position = list.firstElementChild;
    for (const entry of entries) {
      let item = existing.get(entry.id);
      if (!item) {
        item = createEntry(entry);
        if (previousOldestId !== undefined && entry.id < previousOldestId) olderRows.push(item);
      }
      existing.delete(entry.id);
      if (item !== position) list.insertBefore(item, position);
      position = item.nextElementSibling;
      item.querySelector('time').textContent = formatDate.format(new Date(entry.generatedAt));
      for (const label of item.querySelectorAll('[data-history-field]')) {
        label.textContent = fieldLabel(label.dataset.historyField, locale);
        if (label.dataset.historyField === 'summary') {
          label.nextElementSibling.textContent = entry.card.summaries[locale];
        }
      }
    }
    for (const item of existing.values()) item.remove();
    if (focusedRow && !focusedRow.isConnected) {
      (list.lastElementChild?.querySelector('summary') ?? history.firstElementChild).focus();
    }
    return olderRows;
  }

  function cancelRowReveals() {
    for (const reveal of rowReveals) reveal.cancel();
    rowReveals.clear();
  }

  function resetHistoryList() {
    const focused = document.activeElement;
    if (list.contains(focused) || focused === more || focused === goToDownloads) history.firstElementChild.focus();
    cancelRowReveals();
    visibleCount = pageSize;
    loadingMore = false;
    entries = [];
    list.replaceChildren();
    more.hidden = true;
    limitNotice.hidden = true;
  }

  function broadcastChange(message) {
    try {
      channel?.postMessage(message);
    } catch {
      // A messaging failure does not affect an IndexedDB write that has committed.
    }
  }

  function revealRows(rows) {
    if (!motionAllowed.matches) {
      cancelRowReveals();
      return;
    }
    for (const item of rows) {
      const reveal = item.animate?.([
        { opacity: .4, transform: 'translateY(5px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ], { duration: 220, easing: 'ease-out' });
      if (!reveal) continue;
      rowReveals.add(reveal);
      const remove = () => rowReveals.delete(reveal);
      reveal.finished.then(remove, remove);
    }
  }

  async function refresh() {
    const sequence = ++refreshSequence;
    try {
      const result = await listGenerations({ limit: history.open ? visibleCount : 0 });
      if (sequence !== refreshSequence) return;
      count = result.count;
      if (!count) resetHistoryList();
      else if (history.open) entries = result.entries;
      loadFailed = false;
    } catch {
      if (sequence !== refreshSequence) return;
      loadFailed = true;
      resetHistoryList();
    }
    if (history.open) {
      const oldest = loadingMore ? list.lastElementChild : null;
      const olderRows = renderEntries(oldest ? Number(oldest.dataset.entryId) : undefined);
      revealRows(olderRows);
      const hasMore = !loadFailed && entries.length < Math.min(count, maxVisibleEntries);
      if ((olderRows.length || !hasMore) && document.activeElement === more) {
        const next = olderRows[0]?.querySelector('summary');
        (next ?? history.firstElementChild).focus();
      }
      more.hidden = !hasMore;
      limitNotice.hidden = loadFailed || entries.length < maxVisibleEntries || entries.length >= count;
    }
    loadingMore = false;
    renderStatus();
  }

  async function download(format) {
    if (actionPending || !count || loadFailed) return;
    const exportLocale = locale;
    actionPending = true;
    actionStatus = 'preparing';
    renderStatus();
    try {
      const [{ entries: saved }, { downloadGenerations }] = await Promise.all([
        listGenerations(), import('./generation-history-export.js?v=site'),
      ]);
      const t = messages[exportLocale];
      const headers = [t.generatedAt, ...fields.map(field => fieldLabel(field, exportLocale)), t.summaryZh, t.summaryEn];
      if (saved.length) {
        const rows = saved.map(({ generatedAt, card }) => [
          generatedAt, ...fields.map(field => card[field]), card.summaries['zh-HK'], card.summaries.en,
        ]);
        await downloadGenerations(format, [headers, ...rows], exportLocale);
      }
      actionStatus = undefined;
    } catch {
      actionStatus = 'downloadFailed';
    } finally {
      actionPending = false;
      await refresh();
    }
  }

  async function clearHistory() {
    if (dialog.returnValue !== 'clear') return;
    actionPending = true;
    actionStatus = undefined;
    renderStatus();
    try {
      await clearGenerations();
      resetHistoryList();
      broadcastChange('cleared');
      saveFailed = false;
      if ([clear, document.body].includes(document.activeElement)) history.firstElementChild.focus();
    } catch {
      actionStatus = 'clearFailed';
    } finally {
      actionPending = false;
      await refresh();
    }
  }

  history.addEventListener('toggle', () => {
    // Keep closing content out of keyboard navigation while it is still visible.
    body.inert = !history.open;
    if (!history.open) loadingMore = false;
    if (history.open && !actionPending) actionStatus = undefined;
    void refresh();
  });
  more.addEventListener('click', () => {
    if (visibleCount >= maxVisibleEntries) return;
    visibleCount = Math.min(visibleCount + pageSize, maxVisibleEntries);
    loadingMore = true;
    void refresh();
  });
  motionAllowed.addEventListener('change', () => {
    if (!motionAllowed.matches) cancelRowReveals();
  });
  clear.addEventListener('click', () => {
    if (actionPending) return;
    dialog.returnValue = '';
    dialog.showModal();
  });
  dialog.addEventListener('close', clearHistory);
  csv.addEventListener('click', () => download('csv'));
  xlsx.addEventListener('click', () => download('xlsx'));
  goToDownloads.addEventListener('click', () => csv.focus());
  channel?.addEventListener('message', event => {
    if (event.data === 'cleared') resetHistoryList();
    void refresh();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) void refresh();
  });
  void refresh();

  return {
    setLocale(nextLocale) {
      locale = nextLocale;
      for (const label of staticLabels) label.textContent = messages[locale][label.dataset.historyI18n];
      if (history.open) renderEntries();
      renderStatus();
    },
    async record(card) {
      try {
        await addGeneration(card);
        broadcastChange('changed');
      } catch {
        saveFailed = true;
      }
      await refresh();
    },
  };
}
