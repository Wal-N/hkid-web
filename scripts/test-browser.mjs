import assert from 'node:assert/strict';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { chromium, devices, firefox, webkit } from 'playwright';
import { expect } from 'playwright/test';
import { createPreviewServer } from './preview.mjs';
import { checkGenerationHistory, checkGenerationWithoutStorage } from './test-generation-history.mjs';
import { checkContentFades, checkHistoryMotion, checkLayout, checkMobileTopEdge, checkPortraitFooterContrast, checkPrivacyMotion, checkRegenerateGlow, checkTabHoverDuringSlide, checkValidationGlass, checkValidationMotion } from './test-browser-layout.mjs';

const directory = resolve(process.argv[2] || 'dist');
const site = createPreviewServer(directory);
let origin;
before(async () => {
  site.listen(0, '127.0.0.1');
  await once(site, 'listening');
  origin = 'http://127.0.0.1:' + site.address().port;
});
after(() => new Promise(resolve => site.close(resolve)));

const entries = [
  { lang: 'en', path: '/hkid-web/', width: 1280, title: 'HKID Generator & Validator' },
  { lang: 'zh-HK', path: '/hkid-web/zh-hk/', width: 390, title: '香港身份證號碼產生器及驗證工具' },
];

async function expectPageMetadata(page, entry) {
  await expect(page).toHaveTitle(entry.title);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', entry.title);
  await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute('content', entry.title);
  const app = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
  assert.equal(app.name, entry.title);
  assert.equal(app.inLanguage, entry.lang);
  assert.equal(new URL(app.url).pathname, entry.path);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', app.description);
}

async function expectResultMark(message, kind) {
  await expect(message).toHaveClass(/\bresult-message\b/);
  const mark = message.locator('.result-mark');
  await expect(mark).toHaveAttribute('data-result-kind', kind);
  await expect(mark).toBeVisible();
  await expect(message.locator('.success-mark')).toHaveCount(kind === 'ok' ? 1 : 0);
  await expect(message.locator('.failure-mark')).toHaveCount(kind === 'issue' ? 1 : 0);
}

async function exerciseCardDetails(page, lang) {
  const form = page.locator('#card-details-form');
  const results = page.locator('#card-findings');
  const rows = results.locator(':scope > ul.card-finding-list > li.card-finding');
  const rowOrder = () => rows.evaluateAll(items => items.map(item => [item.dataset.field, item.dataset.kind]));
  const needReview = language => language === 'en' ? '1 item to review' : '1 項需要檢視';
  const original = 'BC987654';
  await expect(form).toBeVisible();
  await expect(page.locator('[data-card-i18n="intro"]')).toHaveText(lang === 'en'
    ? 'Checks the format and consistency of the details you enter.' : '檢查輸入資料的格式及一致性');
  await expect(page.locator('#card-pending')).toHaveText(lang === 'en'
    ? 'Run a check to see the results here.' : '提交核對後即可查看結果。');
  const fieldNames = ['chinese', 'english', 'codes', 'birth', 'symbols', 'kind', 'first', 'issued', 'number'];
  const cardType = form.locator('[name="kind"]');
  const fields = form.locator(':is(input, select, textarea)[name]');
  assert.deepEqual(await fields.evaluateAll(controls => controls.map(control => control.name)), fieldNames);
  for (const name of fieldNames.filter(name => name !== 'kind')) {
    await expect(form.locator('[name="' + name + '"]')).toBeVisible();
  }
  await expect(cardType).toBeHidden();
  await expect(form.locator('details:not(.birth-format-help)')).toHaveCount(0);
  const details = {number: 'Y123456(9)', symbols: '***AZ', birth: '15-01-1990', first: '06-21', issued: '01-06-20'};
  for (const [name, value] of Object.entries(details)) {
    await form.locator('[name="' + name + '"]').fill(value);
  }
  await expect(cardType).toBeVisible();
  await cardType.selectOption('permanent');
  await form.locator('#card-submit').click();
  await expect(results.locator('h3')).toHaveText(needReview(lang));
  await expectResultMark(results.locator('h3'), 'issue');
  const expectedOrder = [
    ['birth', 'ok'], ['symbols', 'info'], ['kind', 'ok'], ['first', 'ok'], ['issued', 'more'], ['issued', 'issue'], ['number', 'ok'],
  ];
  await expect(results.locator('details')).toHaveCount(0);
  await expect.poll(rowOrder).toEqual(expectedOrder);
  await expect(rows.last().locator('b')).toBeVisible();
  const issue = results.locator('li[data-field="issued"][data-kind="issue"]');
  await expect(issue.locator(':scope > .result-mark[data-result-kind="issue"]')).toBeVisible();
  await expect(results.locator('.card-finding:not([data-kind="issue"]) .failure-mark')).toHaveCount(0);
  await expect(rows.last().locator(':scope > .result-mark[data-result-kind="ok"]')).toBeVisible();
  await expect(results.locator('.card-finding:not([data-kind="ok"]) .success-mark')).toHaveCount(0);
  await page.locator('#locale-switch').click();
  await expect(results.locator('h3')).toHaveText(needReview(lang === 'en' ? 'zh-HK' : 'en'));
  await expect.poll(rowOrder).toEqual(expectedOrder);
  await expect(rows.first().locator('b')).toHaveText(lang === 'en' ? '出生日期' : 'Date of birth');
  const goToIssue = issue.locator('button');
  await goToIssue.focus();
  await page.goBack();
  await expect(results.locator('h3')).toHaveText(needReview(lang));
  await expect.poll(rowOrder).toEqual(expectedOrder);
  await expect(goToIssue).toBeFocused();
  await page.goForward();
  await expect(results.locator('h3')).toHaveText(needReview(lang === 'en' ? 'zh-HK' : 'en'));
  await expect(goToIssue).toBeFocused();
  await page.goBack();
  await expect(results.locator('h3')).toHaveText(needReview(lang));
  await expect(goToIssue).toBeFocused();
  await goToIssue.press('Enter');
  const issueDate = form.locator('[name="issued"]');
  const issuePicker = form.locator('[data-card-picker="issued"]');
  await expect(issuePicker).toHaveAttribute('aria-errormessage', 'card-issue-issued');
  await expect(issueDate).toBeFocused();
  await issueDate.fill('20-06-2021');
  await expect(issuePicker).not.toHaveAttribute('aria-invalid', 'true');
  await expect(results).toBeHidden();
  await page.locator('#card-submit').click();
  await expect(results.locator('h3')).toHaveText(lang === 'en' ? 'Checks complete' : '核對完成');
  await expectResultMark(results.locator('h3'), 'ok');
  await expect(results.locator('.failure-mark')).toHaveCount(0);
  await page.locator('#tab-generate').click();
  await expect(page.locator('#panel-generate')).toBeVisible();
  await page.locator('#tab-validate').click();
  await expect(issueDate).toBeVisible();
  await expect(issueDate).toHaveValue('20-06-2021');
  await page.locator('[data-check-scope="quick"]').click();
  const quickNumber = page.locator('#number-input');
  await expect(quickNumber).toBeVisible();
  await expect(page.locator('[data-card-i18n="numberIntro"]')).toHaveText(lang === 'en'
    ? 'Checks the number format and check digit.' : '檢查號碼格式及校驗碼');
  await expect(quickNumber).toHaveValue(details.number);
  await quickNumber.fill(original);
  await page.locator('#check-number').click();
  await expect(page.locator('#validation-result')).toHaveAttribute('data-status', 'missing');
  await page.locator('[data-check-scope="full"]').click();
  await expect(issueDate).toBeVisible();
  await expect(issueDate).toHaveValue('20-06-2021');
  await expect(form.locator('[name="number"]')).toHaveValue(original);
  await expect(cardType).toHaveValue('permanent');
  await page.locator('#card-clear').click();
  const firstField = form.locator('[name="chinese"]');
  const submit = form.locator('#card-submit');
  const alert = page.locator('.result-column #card-error');
  const pending = page.locator('.result-column #card-pending');
  await expect(firstField).toBeFocused();
  await expectResultMark(pending, 'waiting');
  await submit.press('Enter');
  await expectResultMark(alert, 'more');
  await expect(alert).toHaveAttribute('role', 'alert');
  await expect(alert).toHaveText(lang === 'en' ? 'No card details entered.' : '尚未輸入任何核對資料。');
  await expect(pending).toBeHidden();
  if (await page.evaluate(() => matchMedia('(max-width: 43.75em)').matches)) {
    await expect(submit).toBeFocused();
    await expect(alert).toBeInViewport();
  } else {
    await expect(firstField).toBeFocused();
  }
  await page.locator('[data-check-scope="quick"]').click();
  await expect(page.locator('#validation-form')).toBeVisible();
  await expect(alert).toBeHidden();
  await page.locator('[data-check-scope="full"]').click();
  await expect(form).toBeVisible();
}

async function exercisePrintedNameAndBirthplace(page, lang) {
  const form = page.locator('#card-details-form');
  const findings = page.locator('#card-findings');
  const chinese = form.locator('[name="chinese"]');
  const symbols = form.locator('[name="symbols"]');
  await form.locator('[name="number"]').fill('Y123456(9)');
  await symbols.fill('ｘ***ａ');
  await form.locator('[name="birth"]').fill('15-01-1990');
  await form.locator('[name="issued"]').fill('15-01-2010');
  await chinese.fill('陳一二三四五六');
  await form.locator('#card-submit').click();
  await expect(chinese).toHaveAttribute('aria-invalid', 'true');
  await expectResultMark(findings.locator('h3'), 'issue');
  await expect(findings.locator('.card-finding[data-kind="issue"] .failure-mark')).toBeVisible();
  const review = findings.locator('.card-finding[data-kind="review"]');
  await expect(review).toContainText('***AX');
  await expect(review).toContainText(lang === 'en' ? /mainland/i : '內地');
  await expect(review.locator('.failure-mark, .success-mark')).toHaveCount(0);
  await expect(findings.locator('.card-finding[data-kind="ok"][data-field="symbols"]')).toHaveCount(0);
  await expect(symbols).not.toHaveAttribute('aria-invalid', 'true');

  await chinese.fill('');
  await form.locator('#card-submit').click();
  await expect(findings.locator('h3')).toHaveText(lang === 'en' ? 'Unusual combination of prefix and birthplace symbol' : '號碼字首與出生地符號的組合不常見');
  await expectResultMark(findings.locator('h3'), 'review');
  await symbols.fill('***AZ');
  await form.locator('#card-submit').click();
  await expect(findings.locator('h3 .success-mark')).toBeVisible();
  await expect(review).toHaveCount(0);
  await form.locator('#card-clear').click();
}

async function exerciseStarsAndCardType(page, lang) {
  const form = page.locator('#card-details-form');
  const findings = page.locator('#card-findings');
  const kind = form.locator('[name="kind"]');
  const symbols = form.locator('[name="symbols"]');
  const issued = form.locator('[name="issued"]');
  const submit = form.locator('#card-submit');
  const passedSymbols = findings.locator('.card-finding[data-kind="ok"][data-field="symbols"]');
  await expect(kind).toBeHidden();
  await expect(kind).toBeDisabled();
  const {width: symbolWidth} = await symbols.boundingBox();
  await symbols.fill('   ');
  await expect(kind).toBeHidden();
  await symbols.fill('CZ');
  await expect(kind).toBeVisible();
  assert.equal((await symbols.boundingBox()).width, symbolWidth);
  await kind.selectOption('permanent');
  await submit.click();
  await expect(kind).toHaveAttribute('aria-invalid', 'true');
  await expect(passedSymbols).toHaveCount(0);
  await symbols.fill('');
  await expect(kind).toBeHidden();
  await expect(kind).toBeDisabled();
  assert.equal((await symbols.boundingBox()).width, symbolWidth);
  await submit.click();
  await expect(page.locator('#card-error')).toBeVisible();
  await symbols.fill('***AZ');
  await expect(kind).toBeVisible();
  await expect(kind).toHaveValue('permanent');
  await submit.click();
  await expect(findings.locator('.card-finding[data-kind="more"]')).not.toHaveCount(0);
  await expectResultMark(findings.locator('h3'), 'more');
  await expect(passedSymbols).toHaveCount(0);
  await symbols.fill('zc***');
  await form.locator('[name="birth"]').fill('10-10-2000');
  await issued.fill('09-10-2018');
  await submit.click();
  await expect(kind).toHaveAttribute('aria-invalid', 'true');
  await expect(kind).toHaveAttribute('aria-errormessage', 'card-issue-kind');
  await expect(symbols).toHaveAttribute('aria-errormessage', 'card-issue-symbols');
  const symbolError = findings.locator('#card-issue-symbols');
  await expect(symbolError).toBeVisible();
  await expect(symbolError).toContainText(lang === 'en' ? 'limited stay' : '居留受限制');
  await expect(symbols).toHaveAttribute('aria-describedby', 'card-issue-symbols-2');
  const ageError = findings.locator('#card-issue-symbols-2');
  await expect(ageError).toBeVisible();
  await expect(ageError).toContainText(lang === 'en' ? 'registration was 17' : '17 歲');
  await expect(findings.locator('.card-finding[data-kind="issue"] .failure-mark')).toHaveCount(3);
  await expect(findings.locator('.card-finding[data-kind="issue"][data-field="symbols"] p')).toHaveText([
    lang === 'en' ? /limited stay/ : /居留受限制/,
    lang === 'en' ? /registration was 17/ : /17 歲/,
  ]);
  await expect(passedSymbols).toHaveCount(0);

  await symbols.fill('***AZ');
  await expect(findings).toBeHidden();
  await submit.click();
  await expect(kind).not.toHaveAttribute('aria-invalid', 'true');
  await expect(kind).not.toHaveAttribute('aria-errormessage', /.+/);
  await expect(symbols).toHaveAttribute('aria-invalid', 'true');
  await expect(findings.locator('.card-finding[data-kind="issue"]')).toHaveCount(1);
  await expect(passedSymbols).toHaveCount(0);
  await issued.fill('10-10-2018');
  await submit.click();
  await expect(findings.locator('h3 .success-mark')).toBeVisible();
  await expect(passedSymbols).not.toHaveCount(0);
  await expect(symbols).not.toHaveAttribute('aria-errormessage', /.+/);
  await expect(findings.locator('#card-issue-symbols')).toHaveCount(0);
  await expect(findings.getByText(lang === 'en' ? /registration was 18/ : /登記當日為 18 歲/)).toBeVisible();
  await form.locator('#card-clear').click();
}

async function exerciseSymbolParsing(page) {
  const form = page.locator('#card-details-form');
  const symbols = form.locator('[name="symbols"]');
  const submit = form.locator('#card-submit');
  const findings = page.locator('#card-findings');
  const symbolIssue = findings.locator('.card-finding[data-kind="issue"]');
  const canonical = findings.locator('.card-finding[data-kind="ok"]');
  await symbols.fill('Z');
  await submit.click();
  await expect(symbolIssue.locator('.failure-mark')).toBeVisible();
  await expect(symbols).toHaveAttribute('aria-invalid', 'true');
  await expect(findings.locator('h3 .failure-mark')).toBeVisible();
  await expect(findings.locator('.card-finding[data-kind="more"]')).toHaveCount(0);
  await expect(findings.locator('.success-mark')).toHaveCount(0);
  await symbols.fill('AZ');
  await submit.click();
  await expect(symbolIssue).toHaveCount(0);
  await expect(symbols).not.toHaveAttribute('aria-invalid', 'true');
  await expect(findings.locator('h3 .success-mark')).toBeVisible();
  await expect(canonical).toContainText('AZ');
  await symbols.fill('nbza');
  await submit.click();
  await expect(canonical).toBeVisible();
  await expect(canonical).toContainText('AZBN');
  await symbols.fill('nbz***a');
  await submit.click();
  const meanings = findings.locator('.card-finding[data-kind="info"][data-field="symbols"]');
  await expect(meanings).toContainText('***AZBN');
  await expect(meanings.locator('button')).toHaveCount(0);
  await expectResultMark(findings.locator('h3'), 'more');
  await expect(canonical).toHaveCount(0);
  for (const [invalid, diagnostic] of [['***ⒶZ', 'Ⓐ'], ['***A\nZ', 'U+000A'], ['\u2002', 'U+2002'], ['ZZ', 'Z'], ['AZX', /Z.*X/]]) {
    await symbols.fill(invalid);
    await expect(symbols).toHaveValue(invalid);
    await submit.click();
    await expect(symbols).toHaveAttribute('aria-invalid', 'true');
    await expect(findings.locator('.card-finding[data-kind="issue"] .failure-mark')).toBeVisible();
    await expect(findings.locator('.card-finding[data-kind="issue"] p')).toContainText(diagnostic);
    await expect(canonical).toHaveCount(0);
  }
  await symbols.fill(' \u00a0\u3000');
  await submit.click();
  await expect(page.locator('#card-error')).toBeVisible();
  await expect(findings).toBeHidden();
  await form.locator('[name="number"]').fill('A123456(3)');
  await submit.click();
  await expect(findings.locator('.card-finding')).toHaveCount(1);
  await expect(findings.locator('h3 .success-mark')).toBeVisible();
  await expect(symbols).not.toHaveAttribute('aria-invalid', 'true');
  await form.locator('#card-clear').click();
}

async function exerciseNumberMethods(page, lang) {
  const form = page.locator('#validation-form');
  const method = form.locator('#number-method-toggle');
  const input = form.locator('#number-input');
  const body = form.locator('#number-body');
  const digit = form.locator('#number-digit');
  const result = page.locator('#validation-result');
  const labels = {en: ['Enter separately', 'Use full number'], 'zh-HK': ['分開輸入', '改用完整號碼']};
  await expect(method).toHaveAccessibleName(labels[lang][0]);
  await expect(method).toHaveAttribute('aria-controls', 'quick-whole quick-parts');
  await expect(input).toHaveAccessibleName(lang === 'en' ? 'Enter a Hong Kong ID number' : '輸入香港身份證號碼');
  await expect(input).toBeVisible();
  await expect(body).toBeHidden();

  const printed = ' Ａ 123456 （３） ';
  await input.fill(printed);
  await input.press('Enter');
  await expect(result).toHaveAttribute('data-status', 'valid');
  await expect(result.locator('p')).toHaveText('A123456(3)');
  await method.press('Enter');
  await expect(method).toHaveAccessibleName(labels[lang][1]);
  await expect(method).toBeFocused();
  await expect(input).toBeHidden();
  await expect(body).toBeVisible();
  await expect(body).toHaveValue('A123456');
  await expect(digit).toHaveValue('3');
  await method.press('Space');
  await expect(method).toBeFocused();
  await expect(method).toHaveAccessibleName(labels[lang][0]);
  await expect(input).toBeVisible();
  await expect(input).toHaveValue(printed);

  await input.fill('A123456(4)');
  await method.click();
  await expect(body).toBeVisible();
  await expect(body).toHaveValue('A123456');
  await expect(digit).toHaveValue('4');
  await digit.press('Enter');
  await expect(result).toHaveAttribute('data-status', 'invalid');
  await expect(result.locator('p')).toContainText('3');
  await expect(digit).toHaveAttribute('aria-invalid', 'true');
  await expect(body).not.toHaveAttribute('aria-invalid', 'true');
  await body.fill('A123456\t');
  await digit.fill(' 4 ');
  await digit.press('Enter');
  await expect(result.locator('p')).toContainText('3');
  await method.click();
  await expect(input).toBeVisible();
  await expect(input).toHaveValue('A123456(4)');
  await input.press('Enter');
  await expect(result).toHaveAttribute('data-status', 'incorrect');
  await expect(result.locator('p')).toContainText('3');
  await method.click();
  await expect(body).toHaveValue('A123456\t');
  await expect(digit).toHaveValue(' 4 ');
  await method.click();
  await expect(input).toBeVisible();

  await input.fill('A000002');
  await input.press('Enter');
  await expect(result).toHaveAttribute('data-status', 'missing');
  await expect(result.locator('p')).toContainText('A');
  await method.click();
  await expect(input).toBeHidden();
  await expect(result).toBeHidden();
  await expect(body).toHaveValue('A000002');
  await expect(digit).toHaveValue('');
  await body.press('Enter');
  await expect(digit).toBeFocused();
  await digit.press('Enter');
  await expect(digit).toHaveAttribute('aria-invalid', 'true');
  await expect(body).not.toHaveAttribute('aria-invalid', 'true');
  await body.fill(' Ａ０００００２ ');
  for (const [raw, status] of [['(A)', 'invalid'], ['2', 'invalid'], [' Ａ ', 'valid']]) {
    await digit.fill(raw);
    await digit.press('Enter');
    await expect(result).toHaveAttribute('data-status', status);
    if (raw === '(A)') {
      await expect(result.locator('#result-title')).toHaveText(lang === 'en' ? 'Invalid check digit format' : '校驗碼格式錯誤');
      await expect(result.locator('p')).toContainText(lang === 'en' ? 'without parentheses' : '毋須括號');
    }
  }
  await expect(result.locator('p')).toHaveText('A000002(A)');
  await page.locator('#locale-switch').click();
  const otherLabels = labels[lang === 'en' ? 'zh-HK' : 'en'];
  await expect(method).toHaveAccessibleName(otherLabels[1]);
  await expect(input).toBeHidden();
  await expect(body).toHaveValue(' Ａ０００００２ ');
  await expect(digit).toHaveValue(' Ａ ');
  await expect(result.locator('#result-title')).toHaveText(lang === 'en' ? '格式及校驗碼相符' : 'Valid format and check digit');
  await page.goBack();
  await expect(body).toHaveValue(' Ａ０００００２ ');
  await expect(digit).toHaveValue(' Ａ ');
  await page.locator('[data-check-scope="full"]').click();
  await expect(page.locator('#card-number')).toBeVisible();
  await expect(page.locator('#card-number')).toHaveValue('A000002(A)');
  await page.locator('[data-check-scope="quick"]').click();
  await expect(body).toBeVisible();
  await expect(method).toHaveAccessibleName(labels[lang][1]);
  await expect(body).toHaveValue(' Ａ０００００２ ');
  await expect(digit).toHaveValue(' Ａ ');
  await method.click();
  await expect(input).toBeVisible();
  await expect(input).toHaveValue('A000002(A)');

  // Preserve the split draft during a mode switch, but reparse a full number after it is edited.
  const replacement = 'A123456(3)';
  await input.fill('');
  await method.click();
  await body.fill(replacement);
  await method.click();
  await expect(input).toHaveValue(replacement);
  await method.click();
  await expect(body).toHaveValue(replacement);
  await expect(digit).toHaveValue('');
  await method.click();
  await input.fill('');
  await input.fill(replacement);
  await method.click();
  await expect(body).toHaveValue('A123456');
  await expect(digit).toHaveValue('3');

  // Editing the shared number in the whole-card form must also refresh the split fields.
  await digit.fill('');
  await body.fill(replacement);
  await page.locator('[data-check-scope="full"]').click();
  const cardNumber = page.locator('#card-number');
  await expect(cardNumber).toHaveValue(replacement);
  await cardNumber.fill('');
  await cardNumber.fill(replacement);
  await page.locator('[data-check-scope="quick"]').click();
  await expect(body).toHaveValue('A123456');
  await expect(digit).toHaveValue('3');
  await method.click();
  await expect(input).toBeVisible();
}

async function exerciseDatePickers(page, lang) {
  const form = page.locator('#card-details-form');
  const text = field => form.locator('[name="' + field + '"]');
  const picker = field => form.locator('[data-card-picker="' + field + '"]');
  const findings = page.locator('#card-findings');
  const formats = form.locator('.birth-format-help summary');
  const hint = form.locator('#birth-format-hint');
  const hintCopy = {
    en: 'DD-MM-YYYY, e.g. 15-01-1990 You can also enter the month and year, or just the year.',
    'zh-HK': '日-月-年，例：15-01-1990 亦可只填月-年或年份。',
  };
  const dateRowPositions = () => form.evaluate(element => ['#card-birth', '[name="symbols"]'].map(selector => {
    const {x, y, width, height} = element.querySelector(selector).getBoundingClientRect();
    return [x + scrollX, y + scrollY, width, height];
  }));
  await expect(formats).toHaveAccessibleName(lang === 'en' ? 'Date of birth formats' : '出生日期格式');
  await expect(formats.locator('use')).toHaveAttribute('href', '#icon-info');
  await expect(hint).toBeHidden();
  await expect(text('birth')).toHaveAccessibleDescription(hintCopy[lang]);
  const positionsBeforeOpening = await dateRowPositions();
  await formats.press('Enter');
  await expect(hint).toBeVisible();
  assert.deepEqual(await dateRowPositions(), positionsBeforeOpening, 'Opening the date format help does not move the input or next row');
  await formats.press('Escape');
  await expect(hint).toBeHidden();
  await expect(formats).toBeFocused();
  await formats.press('Space');
  await expect(hint).toBeVisible();
  await text('birth').focus();
  await expect(hint).toBeHidden();
  await expect(form.locator('[name="design"]')).toHaveCount(0);
  await expect(picker('first')).toHaveAttribute('min', '1949-01');
  await expect(picker('issued')).toHaveAttribute('min', '1949-01-01');
  for (const [field, iso, printed] of [
    ['birth', '2000-02-29', '29-02-2000'],
    ['first', '2011-03', '03-11'],
    ['issued', '2018-03-01', '01-03-18'],
  ]) {
    const native = picker(field);
    if (await native.evaluate(el => el.type === 'text')) {
      await expect(native).toBeHidden();
      await text(field).fill(printed);
    } else {
      await expect(native).toHaveAccessibleName(/\S/);
      // Check the actual tap target without opening the operating system's picker in CI.
      await native.click({ trial: true });
      await native.fill(iso);
      await expect(text(field)).toHaveValue(printed);
      await expect(native).toHaveValue(iso);
    }
    await expect(form.locator('#card-' + field + '-format')).toBeHidden();
  }
  await text('symbols').fill('***AZ');
  await form.locator('#card-submit').click();
  await expect(findings.locator('h3 .success-mark')).toBeVisible();

  // A printed year on its own must survive switching languages and scopes.
  await text('birth').fill('2000');
  await expect(findings).toBeHidden();
  await expect(picker('birth')).toHaveValue('');
  await text('issued').fill('01-03-18');
  await page.locator('#locale-switch').click();
  await expect(formats).toHaveAccessibleName(lang === 'en' ? '出生日期格式' : 'Date of birth formats');
  await expect(formats.locator('use')).toHaveAttribute('href', '#icon-info');
  await expect(text('birth')).toHaveAccessibleDescription(hintCopy[lang === 'en' ? 'zh-HK' : 'en']);
  await expect(picker('birth')).toHaveAttribute('aria-label', lang === 'en' ? /出生/ : /birth/i);
  await expect(text('birth')).toHaveValue('2000');
  await expect(text('issued')).toHaveValue('01-03-18');
  await page.goBack();
  await page.locator('[data-check-scope="quick"]').click();
  await expect(page.locator('#number-input')).toBeVisible();
  await page.locator('[data-check-scope="full"]').click();
  await expect(text('birth')).toBeVisible();
  await expect(text('birth')).toHaveValue('2000');
  await expect(picker('birth')).toHaveValue('');
  await expect(text('issued')).toHaveValue('01-03-18');
  await form.locator('#card-clear').click();
  for (const field of ['birth', 'first', 'issued']) await expect(picker(field)).toHaveValue('');
}

async function exercisePrefixChecks(page) {
  const form = page.locator('#card-details-form');
  const number = form.locator('[name="number"]');
  const symbols = form.locator('[name="symbols"]');
  const findings = page.locator('#card-findings');
  await number.fill('Ｙ１２３４５６');
  await symbols.fill('AX');
  await form.locator('#card-submit').click();
  await expect(findings.locator('.card-finding[data-kind="more"]')).toContainText('9');
  await expect(findings.locator('.card-finding[data-kind="review"]')).toContainText('Y');
  await expect(number).toHaveValue('Ｙ１２３４５６');
  await number.fill('Y123456(8)');
  await form.locator('#card-submit').click();
  await expect(number).toHaveAttribute('aria-invalid', 'true');
  await expect(findings.locator('.card-finding[data-kind="review"]')).toHaveCount(0);
  await symbols.fill('');
  for (const [field, body, date] of [
    ['birth', 'Y123456', '01-04-2005'],
    ['first', 'F123456', '01-2020'],
  ]) {
    await number.fill(body);
    await form.locator('[name="' + field + '"]').fill(date);
    await form.locator('#card-submit').click();
    await expect(findings.locator('.card-finding[data-kind="review"]')).toContainText(body[0]);
    await expect(findings.locator('.card-finding[data-kind="more"]')).toHaveCount(1);
    await form.locator('[name="' + field + '"]').fill('');
  }
  await form.locator('#card-clear').click();
}

async function exercisePrintedNames(page) {
  const form = page.locator('#card-details-form');
  const field = name => form.locator('[name="' + name + '"]');
  const findings = page.locator('#card-findings');
  await field('english').fill("O'CONNOR, MARY-JANE");
  await field('chinese').fill('陳大文');
  await field('codes').fill('7115 1129 2429');
  await form.locator('#card-submit').click();
  await expect(findings.locator('.card-finding[data-kind="ok"]')).toHaveCount(3);
  await expect(findings.locator('details')).toHaveCount(0);
  await page.locator('#locale-switch').click();
  await expect(field('english')).toHaveValue("O'CONNOR, MARY-JANE");
  await expect(field('chinese')).toHaveValue('陳大文');
  await page.goBack();
  await expect(field('english')).toHaveValue("O'CONNOR, MARY-JANE");
  await expect(field('chinese')).toHaveValue('陳大文');
  await expect(field('codes')).toHaveValue('7115 1129 2429');
  await expect(findings.locator('.card-finding[data-kind="ok"]')).toHaveCount(3);
  await expect(findings.locator('details')).toHaveCount(0);
  await field('english').fill(', TAI MAN');
  await field('chinese').fill('陳A');
  await form.locator('#card-submit').click();
  await expect(field('english')).toHaveAttribute('aria-invalid', 'true');
  await expect(field('chinese')).toHaveAttribute('aria-invalid', 'true');
  await expect(findings.locator('.card-finding[data-kind="issue"]')).toHaveCount(2);
  await form.locator('#card-clear').click();
}

async function checkOptionalCardDetails(browser, entry) {
  const page = await browser.newPage({ viewport: { width: entry.width, height: 900 }, reducedMotion: 'reduce' });
  try {
    await page.goto(origin + entry.path);
    await page.locator('#tab-validate').click();
    await exercisePrefixChecks(page);
    await exercisePrintedNames(page);
  } finally {
    await page.close();
  }
}

async function checkSmallScreenNumberResult(browser) {
  const page = await browser.newPage({ viewport: { width: 320, height: 480 }, reducedMotion: 'reduce' });
  try {
    await page.goto(origin + '/hkid-web/');
    await page.locator('#tab-validate').click();
    await page.locator('[data-check-scope="quick"]').click();
    await page.locator('#number-method-toggle').click();
    await expect(page.locator('#check-number')).toBeEnabled();
    const body = page.locator('#number-body');
    const digit = page.locator('#number-digit');
    const result = page.locator('#validation-result');
    await body.fill('A123456');
    await digit.fill('4');
    await digit.press('Enter');
    await expect(result).toHaveAttribute('data-status', 'invalid');
    await expect(result).toBeInViewport({ ratio: 0.99 });
    await expect(digit).toBeFocused();
    await expect(digit).toHaveAccessibleDescription('Incorrect check digit The check digit field should contain only 3');
    await expect(body).toHaveAccessibleDescription('');
    await digit.fill('3');
    await expect(digit).not.toHaveAttribute('aria-describedby');
    await digit.press('Enter');
    await expect(result).toHaveAttribute('data-status', 'valid');
    await expect(result).toBeInViewport({ ratio: 0.99 });
    await expect(digit).not.toHaveAttribute('aria-invalid');
  } finally {
    await page.close();
  }
}

async function checkTouchDateEntry(browser, device) {
  const page = await browser.newPage({ ...device, reducedMotion: 'reduce' });
  try {
    await page.goto(origin + '/hkid-web/zh-hk/');
    await page.locator('#tab-validate').click();
    const form = page.locator('#card-details-form');
    for (const [field, printed, iso] of [
      ['birth', '03-2000', ''], ['first', '03-2012', '2012-03'], ['issued', '01-03-2018', '2018-03-01'],
    ]) {
      const text = form.locator('[name="' + field + '"]');
      const entry = form.locator('.date-entry').filter({ has: page.locator('[name="' + field + '"]') });
      const native = entry.locator('[data-card-picker]');
      await entry.scrollIntoViewIfNeeded();
      const supported = await native.evaluate(el => el.type !== 'text');
      const hit = await entry.evaluate(control => {
        const box = control.getBoundingClientRect();
        const target = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return target?.closest('[data-picker-control]') ? 'picker' : target?.getAttribute('name');
      });
      assert.equal(hit, supported ? 'picker' : field, field + ' tap target');
      if (supported && browser.browserType() === chromium && field === 'birth') {
        await native.tap();
        await expect.poll(() => native.evaluate(el => el.matches(':open'))).toBe(true);
        await page.keyboard.press('Escape');
        await expect.poll(() => native.evaluate(el => el.matches(':open'))).toBe(false);
      }
      if (supported) await entry.locator('.date-manual').tap();
      else await text.tap();
      await expect(text).toBeFocused();
      await text.fill(printed);
      await expect(text).toHaveValue(printed);
      if (supported) await expect(native).toHaveValue(iso);
    }
  } finally {
    await page.close();
  }
}

async function exerciseTools(browser, entry, other) {
  const context = await browser.newContext({
    viewport: { width: entry.width, height: 900 }, reducedMotion: 'reduce',
  });
  try {
    const page = await context.newPage();
    const issues = [];
    const requests = [];
    page.on('pageerror', error => issues.push(error.message));
    page.on('response', response => {
      if (response.status() >= 400) issues.push(response.status() + ' ' + response.url());
    });
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      requests.push(url.pathname);
      if (url.origin === origin) return route.continue();
      issues.push('Unexpected external request to ' + url.origin);
      return route.abort();
    });
    // Exercise the copy handler without touching the developer's system clipboard.
    await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async value => { window.copiedText = value; } },
    }));
    await page.goto(origin + entry.path);
    const number = page.locator('[data-copy="number"] [data-value]');
    const summary = page.locator('[data-copy="summary"] [data-value]');
    const dateFormats = page.locator('#panel-generate [data-format]');
    const formatLabels = {
      en: ['(dd-mm-yyyy)', '(mm-yy)', '(dd-mm-yy)'],
      'zh-HK': ['（日-月-年）', '（月-年）', '（日-月-年）'],
    };
    await expect(number).toHaveText(/^[A-Z]{1,2}\d{6}\([\dA]\)$/);
    const sample = await number.textContent();
    const initialSummary = await summary.textContent();
    await expect(page.locator('html')).toHaveAttribute('lang', entry.lang);
    await expectPageMetadata(page, entry);
    const iconSize = await page.locator('link[rel="icon"][type="image/png"]').evaluate(async link => {
      const icon = new Image();
      icon.src = link.href;
      await icon.decode();
      return [icon.naturalWidth, icon.naturalHeight];
    });
    assert.deepEqual(iconSize, [96, 96]);
    await expect(dateFormats).toHaveText(formatLabels[entry.lang]);
    if (entry.lang === 'zh-HK') {
      const wrappedDateLabels = await dateFormats.evaluateAll(formats => formats
        .map(format => format.parentElement)
        .filter(label => label.getBoundingClientRect().height > parseFloat(getComputedStyle(label).lineHeight) + 1)
        .map(label => label.textContent));
      assert.deepEqual(wrappedDateLabels, [], 'Chinese date format hints fit beside their labels on mobile');
    }
    // Safari can use the solid page background behind its bottom controls.
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(248, 250, 252)');
    await page.waitForLoadState('networkidle');
    const initialRequests = requests.length;
    const buttons = page.locator('[data-copy]');
    await expect(buttons).toHaveCount(10);
    for (const button of await buttons.all()) {
      const value = await button.locator('[data-value]').textContent();
      assert.ok(value);
      await button.click();
      assert.equal(await page.evaluate(() => window.copiedText), value);
    }

    await page.locator('#tab-validate').click();
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(248, 251, 250)');
    await exerciseCardDetails(page, entry.lang);
    await exerciseSymbolParsing(page);
    await exercisePrintedNameAndBirthplace(page, entry.lang);
    await exerciseStarsAndCardType(page, entry.lang);
    await exerciseDatePickers(page, entry.lang);
    await page.locator('[data-check-scope="quick"]').click();
    await exerciseNumberMethods(page, entry.lang);
    const input = page.locator('#number-input');
    const result = page.locator('#validation-result');
    const resultKinds = {valid: 'ok', invalid: 'issue', incorrect: 'issue', missing: 'more', empty: 'more'};
    for (const [raw, status, detail] of [
      [sample, 'valid', sample], ['Ａ 123456 （３）', 'valid', 'A123456(3)'],
      ['A000002(A)', 'valid', 'A000002(A)'], ['A123456(4)', 'incorrect', '3'],
      ['A12X456(3)', 'invalid'], ['', 'empty'], ['BC987654', 'missing', '8'],
    ]) {
      await input.fill(raw);
      await expect(result).toBeHidden();
      await input.press('Enter');
      await expect(result).toHaveAttribute('data-status', status);
      await expectResultMark(result, resultKinds[status]);
      if (detail) await expect(page.locator('#result-detail')).toContainText(detail);
    }
    await page.locator('#locale-switch').click();
    await expect(page).toHaveURL(origin + other.path);
    await expect(page.locator('html')).toHaveAttribute('lang', other.lang);
    await expectPageMetadata(page, other);
    await expect(input).toHaveValue('BC987654');
    await expect(result).toHaveAttribute('data-status', 'missing');
    await page.locator('#tab-generate').click();
    await expect(number).toBeVisible();
    await expect(number).toHaveText(sample);
    await expect(dateFormats).toHaveText(formatLabels[other.lang]);
    await expect(summary).not.toHaveText(initialSummary);
    await page.goBack();
    await expect(summary).toHaveText(initialSummary);
    await expectPageMetadata(page, entry);
    await page.locator('#regenerate').click();
    await expect(page.locator('#live-feedback')).toHaveText(entry.lang === 'en' ? 'New test sample generated' : '已生成測試樣本');
    const nextNumber = await number.textContent();
    await page.locator('#tab-validate').click();
    await input.fill(nextNumber);
    await page.locator('#check-number').click();
    await expect(result).toHaveAttribute('data-status', 'valid');
    await page.locator('#clear-input').click();
    await expect(input).toHaveValue('');
    await expect(result).toBeHidden();
    assert.deepEqual(requests.slice(initialRequests), []);
    assert.deepEqual(issues, []);
  } finally {
    await context.close();
  }
}

async function checkNumberFieldsDuringLoad(browser, edits = {}) {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  let resumeWasm;
  const paused = new Promise(resolve => { resumeWasm = resolve; });
  try {
    await page.route(url => url.pathname.endsWith('/hkid_web_core_bg.wasm'), async route => {
      await paused;
      await route.continue();
    });
    await page.goto(origin + entries[0].path, { waitUntil: 'domcontentloaded' });
    await page.locator('#tab-validate').click();
    await page.locator('[data-check-scope="quick"]').click();
    await page.locator('#number-input').fill('A123456(3)');
    await page.locator('#number-method-toggle').click();
    const body = page.locator('#number-body');
    const digit = page.locator('#number-digit');
    const check = page.locator('#check-number');
    await expect(check).toBeDisabled();
    if (edits.body) await body.fill(edits.body);
    if (edits.digit) await digit.fill(edits.digit);
    resumeWasm();
    await expect(check).toBeEnabled();
    await expect(body).toHaveValue(edits.body ?? 'A123456');
    await expect(digit).toHaveValue(edits.digit ?? '3');
    await check.click();
    await expect(page.locator('#validation-result')).toHaveAttribute('data-status', edits.status ?? 'valid');
  } finally {
    resumeWasm();
    await page.close();
  }
}

async function checkCardRulesRetry(browser) {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const requestedUrls = [];
  try {
    await page.route(url => url.pathname.endsWith('/card-check.js'), route => {
      requestedUrls.push(new URL(route.request().url()));
      return requestedUrls.length === 1 ? route.abort() : route.continue();
    });
    await page.goto(origin + entries[0].path);
    await expect(page.locator('[data-copy="number"] [data-value]')).toHaveText(/\([\dA]\)$/);
    await page.locator('#tab-validate').click();
    await expect(page.locator('#core-message')).toHaveText('Couldn’t load the whole-card checker.');
    await expect(page.locator('#card-submit')).toBeDisabled();
    await page.locator('[name="english"]').fill('CHAN');
    await page.locator('[data-check-scope="quick"]').click();
    await expect(page.locator('#core-status')).toBeHidden();
    await page.locator('#number-input').fill('A123456(3)');
    await page.locator('#check-number').click();
    await expect(page.locator('#validation-result')).toHaveAttribute('data-status', 'valid');
    await page.locator('[data-check-scope="full"]').click();
    await page.locator('#retry-core').click();
    await page.locator('#card-submit').click();
    await expect(page.locator('#card-findings [data-field="english"]')).toHaveAttribute('data-kind', 'ok');
    assert.equal(requestedUrls.length, 2);
    const version = requestedUrls[0].searchParams.get('v');
    assert.match(version ?? '', /^[a-f0-9]{16}$/);
    assert.equal(requestedUrls[1].searchParams.get('v'), version);
    assert.equal(requestedUrls[1].searchParams.get('retry'), '1');
  } finally {
    await page.close();
  }
}

for (const engine of [chromium, firefox, webkit]) {
  test(engine.name() + ' runs the built Pages site', async t => {
    const browser = await engine.launch();
    t.after(() => browser.close());
    for (const entry of entries) {
      const other = entries.find(candidate => candidate !== entry);
      await t.test(entry.lang + ' generation, validation, copy and navigation', () => exerciseTools(browser, entry, other));
      await t.test(entry.lang + ' prefix checks and printed names', () => checkOptionalCardDetails(browser, entry));
    }
    await t.test('generation history persists, paginates, downloads and clears', () => checkGenerationHistory(browser, origin));
    await t.test('hover shine waits for the tool or scope selection to arrive', () => checkTabHoverDuringSlide(browser, origin));
    await t.test('validation scope keeps the tool tabs’ glass and the input format switches independently', () => checkValidationGlass(browser, origin));
    await t.test('privacy disclosure animates in both directions and respects reduced motion', () => checkPrivacyMotion(browser, origin));
    await t.test('generation history and entries animate in both directions and respect reduced motion', () => checkHistoryMotion(browser, origin));
    await t.test('validation panels, scope and input format animate and respect reduced motion', () => checkValidationMotion(browser, origin));
    await t.test('locale and sample replacements fade out and in and respect reduced motion', () => checkContentFades(browser, origin));
    await t.test('the regenerate icon brightens with faster clicks and fades back to rest', () => checkRegenerateGlow(browser, origin));
    await t.test('keyboard number checks show an accessible result in a short mobile viewport', () => checkSmallScreenNumberResult(browser));
    if (engine === chromium || engine === webkit) {
      const device = devices[engine === webkit ? 'iPhone 13' : 'Pixel 7'];
      await t.test('touch dates support native selection and manual entry', () => checkTouchDateEntry(browser, device));
    }
    if (engine === webkit) {
      await t.test('mobile top edge follows the tool and clears on first scroll', () => checkMobileTopEdge(browser, origin));
    }
    if (engine === chromium) {
      await t.test('generation works when history storage is unavailable', () => checkGenerationWithoutStorage(browser, origin));
      await t.test('initial layout, enlarged text and privacy disclosure', () => checkLayout(browser, origin));
      await t.test('portrait footer text meets 4.5:1 contrast in both tools and languages', () => checkPortraitFooterContrast(browser, origin));
      await t.test('a slow core load splits the original full number once ready', () => checkNumberFieldsDuringLoad(browser));
      await t.test('a slow core load preserves manually edited split fields', () =>
        checkNumberFieldsDuringLoad(browser, { body: ' Ａ０００００２ ', digit: ' Ａ ' }));
      await t.test('a slow core load splits the body while retaining a digit the user edited', () =>
        checkNumberFieldsDuringLoad(browser, { digit: ' 4 ', status: 'invalid' }));
    }
    await t.test('retry loads the real WASM after a failed download', async () => {
      const page = await browser.newPage();
      try {
        await page.route(url => url.pathname.endsWith('/hkid_web_core_bg.wasm'), route => route.abort(), { times: 1 });
        await page.goto(origin + entries[1].path);
        await page.locator('#retry-core').click();
        await expect(page.locator('#regenerate')).toBeEnabled();
        await expect(page.locator('[data-copy="number"] [data-value]')).toHaveText(/\([\dA]\)$/);
      } finally {
        await page.close();
      }
    });
    await t.test('the whole-card rules can retry independently of generation and number-only checks', () => checkCardRulesRetry(browser));
  });
}
