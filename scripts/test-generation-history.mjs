import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { expect } from 'playwright/test';
import { read, utils } from '../public/vendor/sheetjs-0.20.3/xlsx.js';

const sample = {
  number: 'A000002(A)', chineseName: '陳大文', englishName: 'CHAN, TAI "MAN"', birthDate: '01-02-1990',
  sex: 'M', commercialCodes: '0007', symbols: '***AZ', firstRegistration: '02-01', registrationDate: '03-02-20',
  summaries: { 'zh-HK': '持有人測試摘要', en: 'Sample holder summary' },
};

async function download(page, format) {
  const [file] = await Promise.all([
    page.waitForEvent('download'), page.locator(`#history-download-${format}`).click(),
  ]);
  assert.match(file.suggestedFilename(), new RegExp(`^hkid-generation-history-\\d{4}-\\d{2}-\\d{2}\\.${format}$`));
  const bytes = await readFile(await file.path());
  if (format === 'csv') assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  const workbook = read(bytes, { type: 'buffer', raw: true });
  assert.equal(workbook.SheetNames.length, 1);
  return utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1, defval: '' });
}

async function showMore(page, { reducedMotion, expectedCount }) {
  await page.bringToFront();
  // Wait for delivery to a pre-existing MediaQueryList, as used by the app.
  const preference = await page.evaluateHandle(value => {
    const query = matchMedia(`(prefers-reduced-motion: ${value})`);
    const state = { applied: query.matches };
    if (!state.applied) query.addEventListener('change', event => { state.applied = event.matches; }, { once: true });
    return state;
  }, reducedMotion);
  try {
    await page.emulateMedia({ reducedMotion });
    await page.waitForFunction(state => state.applied, preference, { timeout: 5000 });
  } finally {
    await preference.dispose();
  }
  const list = page.locator('#history-entries');
  const more = page.locator('#history-more');
  // An animation from the previous page of results can still be finishing or being cancelled.
  await expect.poll(() => list.evaluate(list => [...list.children].every(row => !row.getAnimations().length))).toBe(true);
  await list.evaluate((list, expectedCount) => {
    const previousRows = new Set(list.children);
    window.historyPaginationMotion = new Promise(resolve => {
      const observer = new MutationObserver(() => {
        if (list.children.length !== expectedCount) return;
        observer.disconnect();
        const revealed = [...list.children].filter(row => row.getAnimations().length);
        resolve({ animatedOldRows: revealed.filter(row => previousRows.has(row)).length, animatedRows: revealed.length });
      });
      observer.observe(list, { childList: true });
    });
  }, expectedCount);
  await more.focus();
  await more.press('Enter');
  await expect(list.locator(':scope > li')).toHaveCount(expectedCount);
  return page.evaluate(() => window.historyPaginationMotion);
}

export async function checkGenerationHistory(browser, origin) {
  const context = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
  try {
    const page = await context.newPage();
    const entry = origin + '/hkid-web/';
    await page.goto(entry);
    const history = page.locator('#generation-history');
    const disclosure = history.locator(':scope > summary');
    const saved = page.locator('#history-entries > li');
    const count = page.locator('#history-count');
    await expect(count).toHaveText('(1)');
    await expect(history).not.toHaveAttribute('open');
    const firstNumber = await page.locator('[data-copy="number"] [data-value]').textContent();
    await disclosure.focus();
    await disclosure.press('Enter');
    await expect(saved.first().locator('strong')).toHaveText(firstNumber);
    await page.locator('#regenerate').click();
    await expect(count).toHaveText('(2)');
    await expect(saved.nth(1).locator('strong')).toHaveText(firstNumber);
    await page.locator('#locale-switch').click();
    await expect(count).toHaveText('（2 筆）');
    const latest = saved.first().locator('summary');
    await latest.click();
    await expect(saved.first().locator('dt').first()).toHaveText('身份證號碼');
    await page.reload();
    await expect(count).toHaveText('（3 筆）');
    if (!(await history.evaluate(item => item.open))) await disclosure.click();
    await expect(saved.nth(2).locator('strong')).toHaveText(firstNumber);

    const other = await context.newPage();
    await other.route('**/hkid_web_core_bg.wasm*', route => route.abort());
    await other.goto(entry);
    await expect(other.locator('#retry-core')).toBeVisible();
    await expect(other.locator('#history-count')).toHaveText('(3)');
    await other.locator('#generation-history > summary').click();
    await expect(other.locator('#history-download-csv')).toBeEnabled();

    await page.evaluate(async card => {
      const { addGeneration } = await import('/hkid-web/generation-history-store.js');
      for (let i = 0; i < 99; i++) {
        await addGeneration(card, '2026-01-02T03:04:05.000Z');
      }
    }, sample);
    await disclosure.click();
    await disclosure.click();
    await expect(count).toHaveText('（102 筆）');
    await expect(saved).toHaveCount(20);
    const limitNotice = page.locator('#history-limit');
    const more = page.locator('#history-more');
    await expect(limitNotice).toBeHidden();
    assert.deepEqual(await showMore(page, { reducedMotion: 'no-preference', expectedCount: 40 }),
      { animatedOldRows: 0, animatedRows: 20 });
    await expect(saved.nth(20).locator('summary')).toBeFocused();
    for (const expectedCount of [60, 80, 100]) {
      assert.deepEqual(await showMore(page, { reducedMotion: 'reduce', expectedCount }),
        { animatedOldRows: 0, animatedRows: 0 });
      await expect(saved.nth(expectedCount - 20).locator('summary')).toBeFocused();
    }
    await expect(more).toBeHidden();
    await expect(limitNotice).toContainText('已顯示最新 100 筆樣本。');
    await expect(limitNotice).toBeVisible();
    await page.locator('#locale-switch').click();
    await expect(limitNotice).toContainText('Showing the latest 100 samples.');
    await page.locator('#locale-switch').click();
    await expect(limitNotice).toContainText('已顯示最新 100 筆樣本。');

    const otherHistory = other.locator('#generation-history');
    const otherEntries = other.locator('#history-entries > li');
    const otherDisclosure = otherHistory.locator(':scope > summary');
    await otherDisclosure.click();
    await otherDisclosure.click();
    await expect(other.locator('#history-count')).toHaveText('(102)');
    const otherOldestId = await saved.nth(19).getAttribute('data-entry-id');
    await expect(otherEntries).toHaveCount(20);
    await expect(otherEntries.last()).toHaveAttribute('data-entry-id', otherOldestId);
    await expect(other.locator('#history-body')).toHaveJSProperty('inert', false);
    const oldestVisible = await saved.last().getAttribute('data-entry-id');
    await other.bringToFront();
    await otherEntries.last().locator('summary').focus();
    await expect(otherEntries.last().locator('summary')).toBeFocused();
    // Trigger the other tab's update without moving focus out of the receiving tab.
    await page.locator('#regenerate').evaluate(button => button.click());
    await expect(other.locator('#history-count')).toHaveText('(103)');
    await expect(otherEntries.last()).not.toHaveAttribute('data-entry-id', otherOldestId);
    await expect(otherEntries.last().locator('summary')).toBeFocused();
    await expect(count).toHaveText('（103 筆）');
    await expect(saved).toHaveCount(100);
    await expect(saved.last()).not.toHaveAttribute('data-entry-id', oldestVisible);
    await expect(page.locator(`#history-entries > li[data-entry-id="${oldestVisible}"]`)).toHaveCount(0);
    await expect(more).toBeHidden();
    await page.locator('#history-jump-to-download').press('Enter');
    await expect(page.locator('#history-download-csv')).toBeFocused();

    const csv = await download(page, 'csv');
    const xlsx = await download(page, 'xlsx');
    assert.deepEqual(csv, xlsx);
    assert.equal(xlsx.length, 104);
    assert.deepEqual(xlsx[0].slice(0, 4), ['生成時間（UTC）', '身份證號碼', '中文姓名', '英文姓名']);
    assert.deepEqual(xlsx[2], ['2026-01-02T03:04:05.000Z', sample.number, sample.chineseName,
      sample.englishName, sample.birthDate, sample.sex, sample.commercialCodes, sample.symbols,
      sample.firstRegistration, sample.registrationDate, sample.summaries['zh-HK'], sample.summaries.en]);
    assert.equal(xlsx.at(-1)[1], firstNumber);

    const clearButton = page.locator('#history-clear');
    const dialog = page.locator('#history-clear-dialog');
    const current = await page.locator('[data-copy="number"] [data-value]').textContent();
    await expect(otherEntries).toHaveCount(20);
    await otherDisclosure.click();
    await expect(otherHistory).not.toHaveAttribute('open');
    await clearButton.click();
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('103 筆');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(count).toHaveText('（103 筆）');
    await clearButton.click();
    await dialog.locator('[value="clear"]').click();
    await expect(count).toHaveText('（0 筆）');
    await expect(other.locator('#history-count')).toHaveText('(0)');
    await expect(otherEntries).toHaveCount(0);
    await expect(page.locator('#history-download-xlsx')).toBeDisabled();
    await expect(limitNotice).toBeHidden();
    await expect(page.locator('[data-copy="number"] [data-value]')).toHaveText(current);
    await page.reload();
    await expect(count).toHaveText('（1 筆）');
  } finally {
    await context.close();
  }
}

export async function checkGenerationWithoutStorage(browser, origin) {
  for (const blockChannel of [false, true]) {
    const page = await browser.newPage();
    try {
      await page.addInitScript(blockChannel => {
        Object.defineProperty(window, 'indexedDB', { get() { throw new DOMException('Storage denied', 'SecurityError'); } });
        if (blockChannel) {
          window.BroadcastChannel = class {
            constructor() { throw new DOMException('Messaging denied', 'SecurityError'); }
          };
        }
      }, blockChannel);
      await page.goto(origin + '/hkid-web/');
      await expect(page.locator('#history-save-status')).toBeVisible();
      await expect(page.locator('[data-copy="number"] [data-value]')).toHaveText(/\([\dA]\)$/);
      await page.locator('#regenerate').click();
      await page.locator('#generation-history > summary').click();
      await expect(page.locator('#history-status')).toHaveText('Couldn’t load the generation history.');
      await expect(page.locator('#history-download-csv')).toBeDisabled();
    } finally {
      await page.close();
    }
  }
}
