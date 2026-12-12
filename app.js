import { initCardValidation, setResultMark } from './card-validation.js?v=site';
import { initGenerationHistory } from './generation-history.js?v=site';

// Optional statistics must not hold up the tools if a content blocker rejects a module.
const analytics = import('./analytics.js').catch(() => undefined);
let publicStats;

const messages = {
  'zh-HK': {
    title: '香港身份證號碼產生器及驗證工具', language: 'English', switchLabel: 'Switch to English',
    tabsLabel: '工具', generate: '生成', validate: '驗證', sample: '香港身份證資料範例',
    enterNumber: '輸入香港身份證號碼',
    standardMethod: '改用完整號碼', partsMethod: '分開輸入',
    numberBody: '號碼主體', checkDigit: '校驗碼',
    needParts: '缺少號碼主體及校驗碼', missingBody: '缺少號碼主體', invalidBody: '號碼主體格式錯誤', invalidDigit: '校驗碼格式錯誤',
    bodyFormat: '號碼主體由一至兩個英文字母及六位數字組成。',
    digitFormat: '校驗碼欄只可輸入一個數字（0 至 9）或字母 A，毋須括號。',
    numberFormat: '完整號碼由一至兩個英文字母、六位數字及一位校驗碼組成。校驗碼可為 0 至 9 或 A。',
    description: '產生香港身份證（HKID）測試資料，或在瀏覽器內核對號碼格式、校驗碼、證件符號及登記日期。毋須上傳個人資料。',
    ogImageAlt: '香港身份證號碼產生器及驗證工具 – HKID 測試資料、中文電碼及校驗碼檢查',
    libraryLink: 'HKID 工具庫',
    feedbackLink: '建議及問題回報',
    about: '關於身份證驗證及測試資料',
    aboutChecks: '支援驗證香港身份證（HKID）號碼、模數 11 括號校驗碼（0–9 或 A）、單雙字母字頭（包括 2026 年 7 月 F 轉 L 新字頭）、登記日期及智能身份證符號（如 ***AZ）。',
    aboutSamples: '生成欄位一致的 HKID 測試資料，對齊中文姓名、四位中文電碼、粵語拼音英文姓名及按年齡匹配的證件符號，並可匯出 CSV 或 Excel。',
    aboutPackages: '開源 hkid-utils 套件：',
    privacy: '私隱及用量統計',
    privacyLocal: '生成的樣本會儲存在此瀏覽器。你輸入作驗證的資料只會暫存在記憶體中。兩者均不會上傳。',
    privacyAnalytics: '本網站使用 Google Analytics 4 統計網頁瀏覽次數和樣本生成次數。Google 可能會使用 Cookie 估算訪客人數。',
    privacyLink: 'Google 如何使用來自合作夥伴網站的資料',
    visitorsPending: '累計訪客 — 人', generatedPending: '已生成 — 筆 HKID',
    tapToCopy: '點按資料即可複製', number: '身份證號碼', chineseName: '中文姓名',
    englishName: '英文姓名', birthDate: '出生日期', sex: '性別', commercialCodes: '中文電碼',
    symbols: '證件符號', firstRegistration: '首次登記年月', registrationDate: '登記日期',
    summary: '持有人摘要', notice: '範例資料只供測試。生成資料可能與他人的真實身份證相同。', regenerate: '再生成',
    check: '核對號碼', onDevice: '本機驗證，號碼不會上傳', retry: '再試', loading: '載入中…',
    loadError: '工具載入失敗。', generateError: '未能生成測試樣本。', cardLoadError: '未能載入整張證件核對工具。',
    generated: '已生成測試樣本', copied: '已複製', copyFailed: '複製失敗',
    clear: '清除號碼',
    valid: '格式及校驗碼相符', missing: '缺少校驗碼', incorrect: '校驗碼不符',
    invalid: '號碼格式錯誤', empty: '請輸入身份證號碼', checkError: '未能驗證，請再試。',
    calculated: '計算值', expectedDigitOnly: '校驗碼欄只應填寫',
  },
  en: {
    title: 'HKID Generator & Validator', language: '繁中', switchLabel: '切換至繁中',
    tabsLabel: 'Tools', generate: 'Generate', validate: 'Validate', sample: 'Sample Hong Kong ID details',
    enterNumber: 'Enter a Hong Kong ID number',
    standardMethod: 'Use full number', partsMethod: 'Enter separately',
    numberBody: 'Number body', checkDigit: 'Check digit',
    needParts: 'Number body and check digit missing', missingBody: 'Number body missing', invalidBody: 'Invalid number body', invalidDigit: 'Invalid check digit format',
    bodyFormat: 'The number body consists of one or two letters followed by six digits.',
    digitFormat: 'The check digit field takes a single digit (0–9) or the letter A, without parentheses.',
    numberFormat: 'The number starts with one or two letters followed by six digits. The check digit is 0–9 or A.',
    description: 'Generate sample Hong Kong ID card details for testing. Validate check digits, prefixes, card symbols and registration dates in your browser.',
    ogImageAlt: 'HKID Generator & Validator – sample Hong Kong ID card details and check-digit validator',
    libraryLink: 'HKID Utilities',
    feedbackLink: 'Feedback & bug reports',
    about: 'About HKID checks & test data',
    aboutChecks: 'Validates Hong Kong Identity Card (HKID) numbers, modulo-11 check digits (0–9 or A), single- and double-letter prefixes (including the July 2026 F-to-L transition), registration dates and smart-card symbols such as ***AZ.',
    aboutSamples: 'Generates consistent HKID test samples with matching Chinese names, four-digit Chinese Commercial Codes, Cantonese romanisation, age-appropriate symbols and CSV or Excel export.',
    aboutPackages: 'Open-source hkid-utils packages:',
    privacy: 'Privacy and analytics',
    privacyLocal: 'Generated samples are saved in this browser. Details you enter for validation stay in memory while the page is open. Neither is uploaded.',
    privacyAnalytics: 'This site uses Google Analytics 4 to count page views and generated samples. Google may use cookies to estimate how many people visit.',
    privacyLink: 'How Google uses data from partner sites',
    visitorsPending: 'Visitors: —', generatedPending: 'HKIDs generated: —',
    tapToCopy: 'Tap a value to copy', clickToCopy: 'Click a value to copy', number: 'HKID number',
    chineseName: 'Chinese name', englishName: 'English name', birthDate: 'Date of birth',
    sex: 'Sex', commercialCodes: 'Commercial codes', symbols: 'Card symbols',
    firstRegistration: 'First registration', registrationDate: 'Date of registration',
    summary: 'Holder summary', notice: 'This sample is for testing only. The generated details may match those on someone’s real Hong Kong identity card.', regenerate: 'Regenerate',
    check: 'Check number', onDevice: 'On-device check · No upload', retry: 'Retry', loading: 'Loading…',
    loadError: 'Couldn’t load the tools.', generateError: 'Couldn’t generate a test sample.', cardLoadError: 'Couldn’t load the whole-card checker.',
    generated: 'New test sample generated', copied: 'Copied', copyFailed: 'Copy failed',
    clear: 'Clear number',
    valid: 'Valid format and check digit', missing: 'Check digit missing',
    incorrect: 'Incorrect check digit', invalid: 'Invalid number format',
    empty: 'Enter an HKID number', checkError: 'Couldn’t check the number. Try again.',
    calculated: 'Calculated digit', expectedDigitOnly: 'The check digit field should contain only',
  },
};

const chineseDateFormats = {
  'dd-mm-yyyy': '日-月-年',
  'mm-yy': '月-年',
  'dd-mm-yy': '日-月-年',
};

const byId = id => document.getElementById(id);
const modes = ['generate', 'validate'];
const quickResultKinds = {
  valid: 'ok', invalid: 'issue', incorrect: 'issue', missing: 'more', empty: 'more', checkError: 'unavailable',
};
const copyButtons = [...document.querySelectorAll('[data-copy]')];
const sampleValues = [...document.querySelectorAll('[data-copy] [data-value]')];
const motionAllowed = matchMedia('(prefers-reduced-motion: no-preference)');
const stackedResults = matchMedia('(max-width: 43.75em)');
const localeSwitch = byId('locale-switch');
const localePages = Object.fromEntries(
  [...document.querySelectorAll('link[rel="alternate"][hreflang]')]
    .map(link => [link.hreflang, new URL(link.href)])
);
const tabList = document.querySelector('[role="tablist"]');
const regenerateButton = byId('regenerate');
const toolCard = byId('tool-card');
const input = byId('number-input');
const numberMethodToggle = byId('number-method-toggle');
const numberMethodLabel = numberMethodToggle.querySelector('[data-i18n]');
const numberFields = byId('quick-number-fields');
const quickWhole = byId('quick-whole');
const quickParts = byId('quick-parts');
const numberBody = byId('number-body');
const numberDigit = byId('number-digit');
const splitDigitPattern = /^[ \t\r\n\u00a0\u3000]*([0-9Aa０-９Ａａ])[ \t\r\n\u00a0\u3000]*$/u;
let partsDraft;
let pendingSplitSource;
const dateInHongKong = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Hong_Kong', year: 'numeric', month: '2-digit', day: '2-digit',
});
function referenceDate() {
  const parts = Object.fromEntries(dateInHongKong.formatToParts(new Date()).map(p => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

let locale = document.documentElement.lang;
let mode = 'generate';
let card = null;
let validation = null;
let validationSequence = 0;
let core;
let coreReady = false;
let moduleAttempts = 0;
let cardRulesState = 'loading';
let cardRulesAttempts = 0;
let busy = false;
let issue = null;
let copySequence = 0;
let feedbackTimeout;
let copyFade;
let cardResize;
let panelReveal;
let localeReveals = [];
let sampleReveals = [];
let numberFieldsResize;
let useNumberParts = false;
const activeGlassSlides = new WeakMap();
let refreshAngle = 0;
let refreshGlow = 0;
let lastRefreshClick = 0;
let refreshGlowTimeout;
const t = key => messages[locale][key];
const generationHistory = initGenerationHistory({
  locale, fieldLabel: (field, language) => messages[language][field], motionAllowed,
});
const modeSwitch = createSwitchFade(() => mode, () => [byId(`panel-${mode}`)], selectMode);
const numberMethodSwitch = createSwitchFade(() => quickWhole.hidden, () => [numberFields], applyNumberMethod);
const localeTransition = createSwitchFade(() => locale, localeText, applyLocale);
const sampleTransition = createSwitchFade(() => card, () => card && mode === 'generate' ? sampleValues : [], applyCard);
const cardValidation = initCardValidation({
  getCore: () => core,
  referenceDate,
  motionAllowed,
  stackedResults,
  resizeWithGlass,
  fadeInPanel,
  createSwitchFade,
  onScopeChange: renderControls,
});

function renderCard() {
  if (card) {
    for (const button of copyButtons) {
      const field = button.dataset.copy;
      const value = button.querySelector('[data-value]');
      if (field === 'summary') value.firstElementChild.textContent = card.summaries[locale];
      else value.textContent = card[field];
    }
  }
  byId('sample-content').inert = !card;
}

function renderValidation() {
  const box = byId('validation-result');
  box.hidden = !validation;
  for (const field of [input, numberBody, numberDigit]) {
    field.removeAttribute('aria-invalid');
    if (field === input) field.setAttribute('aria-describedby', 'quick-number-example');
    else field.removeAttribute('aria-describedby');
  }
  if (!validation) {
    delete box.dataset.status;
    byId('result-title').textContent = '';
    byId('result-detail').textContent = '';
    return;
  }
  const {status, number, digit, title, hint} = validation;
  box.dataset.status = status;
  setResultMark(box.firstElementChild, quickResultKinds[status]);
  byId('result-title').textContent = t(title || status);
  const detail = digit ? `${t(hint || 'calculated')} ${digit}` : hint ? t(hint) : number || '';
  byId('result-detail').textContent = detail;
  byId('result-detail').hidden = !detail;
  if (['empty', 'invalid', 'incorrect'].includes(status)) {
    const fields = quickWhole.hidden ? [numberBody, numberDigit] : [input];
    for (const field of fields) {
      if (validation.invalidField && validation.invalidField !== field) continue;
      if (status === 'empty' && field.value.trim()) continue;
      field.setAttribute('aria-invalid', 'true');
      const description = ['result-title'];
      if (detail) description.push('result-detail');
      if (field === input) description.push('quick-number-example');
      field.setAttribute('aria-describedby', description.join(' '));
    }
  }
}

function renderControls() {
  const status = byId('core-status');
  const showingCardRules = coreReady && mode === 'validate' && byId('panel-validate').dataset.scope === 'full';
  const visibleIssue = showingCardRules
    ? (cardRulesState === 'error' ? 'cardLoadError' : null)
    : (!coreReady || mode === 'generate' ? issue : null);
  status.hidden = coreReady && !visibleIssue && !(showingCardRules && cardRulesState === 'loading');
  byId('copy-hint').hidden = !card || !status.hidden;
  byId('core-message').textContent = t(visibleIssue || 'loading');
  byId('retry-core').hidden = !visibleIssue;
  byId('retry-core').disabled = !showingCardRules && busy;
  // Keep the regenerate button visually steady while the sample changes.
  regenerateButton.disabled = !coreReady;
  if (coreReady && busy) regenerateButton.setAttribute('aria-disabled', 'true');
  else regenerateButton.removeAttribute('aria-disabled');
  byId('check-number').disabled = !coreReady;
  byId('clear-input').hidden = input.value.length === 0;
  cardValidation.setReady(coreReady);
}

function renderLocale() {
  const otherLocale = locale === 'en' ? 'zh-HK' : 'en';
  document.documentElement.lang = locale;
  document.title = t('title');
  document.querySelector('meta[name="description"]').content = t('description');
  document.querySelector('link[rel="canonical"]').href = localePages[locale].href;
  const og = property => document.querySelector(`meta[property="${property}"]`);
  const meta = name => document.querySelector(`meta[name="${name}"]`);
  if (og('og:title')) og('og:title').content = t('title');
  if (og('og:description')) og('og:description').content = t('description');
  if (og('og:url')) og('og:url').content = localePages[locale].href;
  if (og('og:image:alt')) og('og:image:alt').content = t('ogImageAlt');
  if (og('og:locale')) og('og:locale').content = locale === 'zh-HK' ? 'zh_HK' : 'en_HK';
  if (og('og:locale:alternate')) og('og:locale:alternate').content = locale === 'zh-HK' ? 'en_HK' : 'zh_HK';
  if (meta('twitter:title')) meta('twitter:title').content = t('title');
  if (meta('twitter:description')) meta('twitter:description').content = t('description');
  const schema = document.querySelector('script[type="application/ld+json"]');
  if (schema) {
    const app = JSON.parse(schema.textContent);
    if (app.inLanguage !== locale) {
      schema.textContent = JSON.stringify({
        ...app, inLanguage: locale, url: localePages[locale].href,
        name: t('title'), alternateName: messages[otherLocale].title, description: t('description'),
      });
    }
  }
  for (const node of document.querySelectorAll('[data-i18n]')) {
    const key = node.dataset.i18n;
    const desktopHint = key === 'tapToCopy' && locale === 'en' && matchMedia('(pointer: fine)').matches;
    node.textContent = t(desktopHint ? 'clickToCopy' : key);
  }
  for (const node of document.querySelectorAll('[data-format]')) {
    const format = node.dataset.format;
    node.textContent = locale === 'zh-HK' ? `（${chineseDateFormats[format]}）` : ` (${format})`;
  }
  localeSwitch.lang = otherLocale;
  localeSwitch.hreflang = otherLocale;
  localeSwitch.pathname = localePages[otherLocale].pathname;
  localeSwitch.setAttribute('aria-label', t('switchLabel'));
  tabList.setAttribute('aria-label', t('tabsLabel'));
  byId('clear-input').setAttribute('aria-label', t('clear'));
  cardValidation.setLocale(locale);
  generationHistory.setLocale(locale);
  renderCard();
  renderValidation();
  renderControls();
  publicStats?.renderStats(locale);
}

function clearCopyFeedback() {
  ++copySequence;
  clearTimeout(feedbackTimeout);
  copyFade?.cancel();
  copyFade = undefined;
  for (const button of copyButtons) {
    button.querySelector('.copy-feedback').hidden = true;
    button.classList.remove('is-copied', 'copy-error');
  }
  byId('live-feedback').textContent = '';
}

async function copyField(button) {
  clearCopyFeedback();
  const sequence = copySequence;
  const value = button.querySelector('[data-value]').textContent;
  let message = 'copied';
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    message = 'copyFailed';
  }
  if (sequence !== copySequence) return;
  const feedback = button.querySelector('.copy-feedback');
  feedback.textContent = t(message);
  feedback.hidden = false;
  button.classList.add(message === 'copied' ? 'is-copied' : 'copy-error');
  if (message === 'copied' && motionAllowed.matches) {
    copyFade = feedback.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 100, easing: 'ease-out' });
  }
  byId('live-feedback').textContent = t(message);
  feedbackTimeout = setTimeout(clearCopyFeedback, 1800);
}

function createSwitchFade(getCurrent, getPanels, apply) {
  let target = getCurrent();
  let fades = [];

  function finish() {
    for (const fade of fades) fade.cancel();
    fades = [];
    if (target !== getCurrent()) apply(target);
  }

  function request(next) {
    if (next === target) return;
    target = next;
    const panels = getPanels();
    const first = fades[0];
    const undoBeforeFade = first && !first.currentTime && next === getCurrent();
    if (!motionAllowed.matches || !panels.length || panels.some(panel => !panel.animate) || undoBeforeFade) {
      finish();
    } else if (first) {
      for (const fade of fades) fade.reverse();
    } else {
      // Read the current opacity before replacing a reveal that is still in progress.
      fades = panels.map(panel => panel.animate([{opacity: getComputedStyle(panel).opacity}, {opacity: 0}], {
        duration: 90, easing: 'ease-out', fill: 'both',
      }));
      const [exit] = fades;
      exit.onfinish = () => {
        if (fades[0] === exit) finish();
      };
    }
  }

  motionAllowed.addEventListener('change', () => {
    if (!motionAllowed.matches) finish();
  });
  return {request, finish};
}

function fadeInPanel(panel) {
  if (motionAllowed.matches) {
    return panel.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
  }
}

function revealPanels(panels, previous) {
  for (const fade of previous) fade.cancel();
  return panels.map(fadeInPanel).filter(Boolean);
}

function revealActivePanel() {
  panelReveal?.cancel();
  panelReveal = fadeInPanel(byId(`panel-${mode}`));
}

function trackGlassSlide(control) {
  const slide = control.getAnimations?.({subtree: true}).find(animation =>
    animation.transitionProperty === 'transform' || animation.transitionProperty === 'clip-path');
  control.toggleAttribute('data-sliding', Boolean(slide));
  if (slide) {
    activeGlassSlides.set(control, slide);
    const restoreShine = () => {
      // A reversal can start a new slide before the cancelled one settles.
      if (activeGlassSlides.get(control) === slide) {
        control.removeAttribute('data-sliding');
        activeGlassSlides.delete(control);
      }
    };
    slide.finished.then(restoreShine, restoreShine);
  }
  return slide;
}

function resizePanel(container, fromHeight, timing) {
  if (!fromHeight) return;
  const toHeight = container.getBoundingClientRect().height;
  if (!toHeight || toHeight === fromHeight) return;
  const endHeight = CSS.supports('interpolate-size', 'allow-keywords') ? 'auto' : `${toHeight}px`;
  return container.animate?.([
    {height: `${fromHeight}px`, overflow: 'clip'}, {height: endHeight, overflow: 'clip'},
  ], timing);
}

function resizeWithGlass(control, container, fromHeight) {
  const slide = trackGlassSlide(control);
  if (!fromHeight) return;
  // CSS shortens a reversed slide. Resize the panel over the same interval.
  const glass = getComputedStyle(control, '::before');
  const duration = slide?.effect.getTiming().duration ?? parseFloat(glass.transitionDuration) * 1000;
  return resizePanel(container, fromHeight, {duration, easing: glass.transitionTimingFunction});
}

function selectMode(next) {
  const switching = next !== mode;
  // Read the displayed height before cancelling so a quick reversal starts where it is.
  const fromHeight = switching && motionAllowed.matches ? toolCard.getBoundingClientRect().height : 0;
  if (switching) cardResize?.cancel();
  clearCopyFeedback();
  mode = next;
  document.body.dataset.mode = mode;
  if (switching) byId(`${mode}-status`).append(byId('core-status'));
  for (const name of modes) {
    const selected = mode === name;
    const tab = byId(`tab-${name}`);
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    byId(`panel-${name}`).hidden = !selected;
  }
  renderControls();
  if (switching) {
    revealActivePanel();
    cardResize = resizeWithGlass(tabList, toolCard, fromHeight);
  }
}

motionAllowed.addEventListener('change', () => {
  if (!motionAllowed.matches) {
    clearTimeout(refreshGlowTimeout);
    refreshGlow = 0;
    regenerateButton.style.removeProperty('--refresh-glow');
    cardResize?.cancel();
    panelReveal?.cancel();
    numberFieldsResize?.cancel();
    for (const fade of [...localeReveals, ...sampleReveals]) fade.cancel();
  }
});

function applyCard(next) {
  clearCopyFeedback();
  card = next;
  void generationHistory.record(next);
  renderCard();
  if (mode === 'generate') {
    sampleReveals = revealPanels(sampleValues, sampleReveals);
    byId('live-feedback').textContent = t('generated');
  }
  analytics.then(module => module?.recordGeneration());
  busy = false;
  renderControls();
}

async function nextCard() {
  if (busy) return;
  busy = true;
  issue = null;
  clearCopyFeedback();
  renderControls();
  try {
    if (!coreReady) {
      if (!core) {
        const url = new URL('./public/core/api.js', import.meta.url);
        const version = new URL(import.meta.url).searchParams.get('v');
        if (version) url.searchParams.set('v', version);
        // A browser can cache a failed module request for the lifetime of the page.
        if (moduleAttempts) url.searchParams.set('retry', String(moduleAttempts));
        moduleAttempts++;
        core = await import(url.href);
      }
      await core.loadCore();
      coreReady = true;
      resolvePendingSplit();
    }
    const next = await core.generateCard(referenceDate());
    sampleTransition.request(next);
    return true;
  } catch {
    issue = coreReady ? 'generateError' : 'loadError';
    busy = false;
    renderControls();
  }
}

async function loadCardRules() {
  cardRulesState = 'loading';
  renderControls();
  const url = new URL('./public/core/card-check.js?v=site', import.meta.url);
  // A browser can cache a failed module request for the lifetime of the page.
  if (cardRulesAttempts) url.searchParams.set('retry', String(cardRulesAttempts));
  cardRulesAttempts++;
  try {
    cardValidation.setRules(await import(url.href));
    cardRulesState = 'ready';
  } catch {
    cardRulesState = 'error';
  }
  renderControls();
}

function clearValidation() {
  ++validationSequence;
  validation = null;
  byId('live-feedback').textContent = '';
  renderValidation();
  renderControls();
}

function showNumberParts() {
  // Keep separately entered text intact when revisiting this method.
  if (partsDraft?.source === input.value) {
    numberBody.value = partsDraft.body;
    numberDigit.value = partsDraft.digit;
    return;
  }
  if (!coreReady) pendingSplitSource = input.value;
  const parsed = coreReady ? core.validateNumber(input.value) : null;
  if (parsed?.status === 'valid' || parsed?.status === 'incorrect') {
    const {body, digit} = core.recognizedNumberParts(input.value);
    numberBody.value = body;
    numberDigit.value = digit;
  } else {
    numberBody.value = input.value;
    numberDigit.value = '';
  }
}

function resolvePendingSplit() {
  if (pendingSplitSource === undefined) return;
  const source = pendingSplitSource;
  pendingSplitSource = undefined;
  if (!partsDraft) {
    if (quickWhole.hidden) showNumberParts();
    return;
  }
  // The user edited just the digit. Reparse the inherited body and retain their digit.
  const parsed = core.validateNumber(source);
  if (parsed.status === 'valid' || parsed.status === 'incorrect') {
    numberBody.value = core.recognizedNumberParts(source).body;
    syncNumberFromParts();
    cardValidation.syncFullNumber();
  }
}

function syncNumberFromParts() {
  const body = numberBody.value;
  const digit = numberDigit.value;
  const recognizedDigit = digit.match(splitDigitPattern)?.[1];
  const combinedBody = recognizedDigit ? body.replace(/[ \t\r\n\u00a0\u3000]+$/u, '') : body;
  // The full-card and standard checkers share the complete-number field.
  input.value = digit ? `${combinedBody}(${recognizedDigit ?? digit})` : body;
  if (coreReady && core.checkNumberParts(body, digit)) input.value = core.completeNumber(body);
  partsDraft = {source: input.value, body, digit};
}

function applyNumberMethod(split) {
  // Read the displayed height before cancelling a resize that is still running.
  const fromHeight = motionAllowed.matches ? numberFields.getBoundingClientRect().height : 0;
  numberFieldsResize?.cancel();
  const outgoing = split ? quickWhole : quickParts;
  const moveFocus = outgoing.contains(document.activeElement);
  quickWhole.hidden = split;
  quickParts.hidden = !split;
  if (split) showNumberParts();
  clearValidation();
  numberFieldsResize = resizePanel(numberFields, fromHeight, {duration: 220, easing: 'ease-out'});
  if (moveFocus) (split ? numberBody : input).focus({preventScroll: true});
}

function quickNumberResult() {
  const raw = input.value;
  if (quickWhole.hidden) {
    const body = numberBody.value;
    const digit = numberDigit.value;
    if (!body.trim() && !digit.trim()) return {status: 'empty', title: 'needParts'};
    if (!body.trim()) return {status: 'empty', title: 'missingBody', hint: 'bodyFormat'};
    if (!digit.trim()) return {status: 'empty', title: 'missing', hint: 'digitFormat'};
    if (core.checkNumberParts(body, digit)) return {status: 'valid', number: core.completeNumber(body)};
    const bodyResult = core.validateNumber(body);
    if (bodyResult.status !== 'missing') {
      return {status: 'invalid', title: 'invalidBody', hint: 'bodyFormat', invalidField: numberBody};
    }
    // Match the separate-field syntax of hkid-utils when explaining a rejected digit.
    if (!splitDigitPattern.test(digit)) {
      return {status: 'invalid', title: 'invalidDigit', hint: 'digitFormat', invalidField: numberDigit};
    }
    return {status: 'invalid', title: 'incorrect', digit: bodyResult.digit, hint: 'expectedDigitOnly', invalidField: numberDigit};
  }
  if (!raw.trim()) return {status: 'empty'};
  const result = core.validateNumber(raw);
  if (result.status === 'invalid') return {...result, hint: 'numberFormat'};
  return result;
}

async function checkNumber(event) {
  event.preventDefault();
  if (!coreReady) return;
  numberMethodSwitch.finish();
  const sequence = ++validationSequence;
  let result;
  try {
    result = await quickNumberResult();
  } catch {
    result = {status: 'checkError'};
  }
  if (sequence !== validationSequence) return;
  validation = result;
  renderValidation();
  if (mode === 'validate') {
    const detail = byId('result-detail').textContent;
    byId('live-feedback').textContent = [t(result.title || result.status), detail].filter(Boolean).join(' · ');
    if (stackedResults.matches) byId('validation-result').scrollIntoView({block: 'nearest'});
  }
}

function enableGlassShine(button) {
  function reset() {
    button.style.removeProperty('--shine-x');
    button.style.removeProperty('--shine-y');
  }

  function track(event) {
    if (!event.isPrimary || !motionAllowed.matches) return;
    const bounds = button.getBoundingClientRect();
    button.style.setProperty('--shine-x', `${event.clientX - bounds.left}px`);
    button.style.setProperty('--shine-y', `${event.clientY - bounds.top}px`);
  }

  for (const event of ['pointerenter', 'pointermove', 'pointerdown']) {
    button.addEventListener(event, track);
  }
  button.addEventListener('pointerleave', reset);
  button.addEventListener('pointercancel', reset);
  button.addEventListener('pointerup', event => {
    if (event.pointerType !== 'mouse') reset();
  });
  motionAllowed.addEventListener('change', reset);
}

for (const button of document.querySelectorAll('.glass-button, .number-card, .glass-segment')) {
  enableGlassShine(button);
}
function localeText() {
  return [...document.querySelectorAll('[data-i18n], [data-card-i18n]:not(option), [data-format], [data-locale-text]')]
    .filter(element => element.getClientRects().length > 0);
}

function applyLocale(next) {
  clearCopyFeedback();
  locale = next;
  renderLocale();
  localeReveals = revealPanels(localeText(), localeReveals);
}

function syncLocaleWithUrl() {
  const path = location.pathname.replace(/\/index\.html$/, '/');
  localeTransition.request(path === localePages['zh-HK'].pathname ? 'zh-HK' : 'en');
}

localeSwitch.addEventListener('click', event => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  // Native link navigation still works if the browser restricts same-document history.
  try {
    if (localeSwitch.href !== location.href) history.pushState(null, '', localeSwitch.href);
  } catch { return; }
  event.preventDefault();
  syncLocaleWithUrl();
});
window.addEventListener('popstate', syncLocaleWithUrl);

const topEdge = byId('top-edge');
const toolbar = document.querySelector('.toolbar');
const footer = document.querySelector('footer');
const viewport = window.visualViewport;
function syncPageEdges() {
  const y = window.scrollY;
  const visibleTop = viewport?.offsetTop ?? 0;
  const visibleBottom = Math.max(window.innerHeight, visibleTop + (viewport?.height ?? 0));
  // Safari uses one colour behind both edges. Release the top colour while
  // the document still covers the bottom, before a fling can expose it.
  const nearTop = toolbar.getBoundingClientRect().bottom > visibleTop
    && footer.getBoundingClientRect().top > visibleBottom;
  // Safari extends a fixed element's solid colour over content behind the clock.
  topEdge.toggleAttribute('hidden', y > 0);
  document.body.toggleAttribute('data-top-canvas', nearTop);
  document.body.toggleAttribute('data-top-pull', y < 0);
}
syncPageEdges();
window.addEventListener('scroll', syncPageEdges, { passive: true });
window.addEventListener('scrollend', syncPageEdges);
window.addEventListener('resize', syncPageEdges);
window.addEventListener('pageshow', syncPageEdges);
viewport?.addEventListener('resize', syncPageEdges);
viewport?.addEventListener('scroll', syncPageEdges, { passive: true });
new ResizeObserver(syncPageEdges).observe(document.body);

// Colour the rubber-band space before Safari reports the first negative scroll offset.
let touchStartY = null;
let previousTouchY = null;
function trackTopPull(event) {
  const touchY = event.touches.length === 1 ? event.touches[0].clientY : null;
  const y = window.scrollY;
  if (event.type === 'touchstart' || touchY === null) touchStartY = touchY;
  // Reversing a bottom pull can move the finger down while the page is still at its end.
  const crossingTop = event.type === 'touchmove' && touchStartY !== null && touchY > touchStartY
    && previousTouchY !== null && (y === 0 || document.body.hasAttribute('data-top-canvas'))
    && touchY - previousTouchY > Math.max(0, y);
  document.body.toggleAttribute('data-top-pull', y < 0 || crossingTop);
  previousTouchY = touchY;
}
for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) {
  window.addEventListener(type, trackTopPull, { passive: true });
}

for (const [id, bodySelector] of [['about', '.about-body'], ['privacy', '.privacy-body']]) {
  const disclosure = byId(id);
  disclosure.addEventListener('toggle', () => {
    // Keep links out of keyboard navigation while the closing text is still visible.
    disclosure.querySelector(bodySelector).inert = !disclosure.open;
  });
}
for (const segment of document.querySelectorAll('.glass-segment')) {
  const refractedFace = segment.querySelector('.segment-face').cloneNode(true);
  refractedFace.classList.add('segment-refraction');
  refractedFace.setAttribute('aria-hidden', 'true');
  segment.append(refractedFace);
}
for (const name of modes) {
  const tab = byId(`tab-${name}`);
  tab.addEventListener('click', () => modeSwitch.request(name));
}
for (const control of document.querySelectorAll('.glass-segments:has(> button)')) {
  const [first, last] = control.querySelectorAll(':scope > button');
  control.addEventListener('keydown', event => {
    let next;
    switch (event.key) {
      case 'Home': next = first; break;
      case 'End': next = last; break;
      case 'ArrowRight':
      case 'ArrowLeft': next = event.target === first ? last : first; break;
      default: return;
    }
    event.preventDefault();
    next.click();
    next.focus();
  });
}
for (const button of copyButtons) button.addEventListener('click', () => copyField(button));
regenerateButton.addEventListener('click', async () => {
  if (motionAllowed.matches) {
    // Count taps even while the previous sample is fading into place.
    const now = performance.now();
    refreshGlow = Math.min(1, 0.22 + refreshGlow * Math.exp(-(now - lastRefreshClick) / 650));
    lastRefreshClick = now;
    regenerateButton.style.setProperty('--refresh-glow', refreshGlow);
    clearTimeout(refreshGlowTimeout);
    refreshGlowTimeout = setTimeout(() => regenerateButton.style.removeProperty('--refresh-glow'), 220);
  }
  if (await nextCard() && motionAllowed.matches) {
    refreshAngle += 360;
    regenerateButton.style.setProperty('--refresh-angle', `${refreshAngle}deg`);
  }
});
byId('retry-core').addEventListener('click', () => {
  if (coreReady && mode === 'validate' && byId('panel-validate').dataset.scope === 'full' && cardRulesState === 'error') {
    loadCardRules();
  } else {
    nextCard();
  }
});
byId('validation-form').addEventListener('submit', checkNumber);
numberMethodToggle.addEventListener('click', () => {
  useNumberParts = !useNumberParts;
  numberMethodLabel.dataset.i18n = useNumberParts ? 'standardMethod' : 'partsMethod';
  numberMethodLabel.textContent = t(numberMethodLabel.dataset.i18n);
  numberMethodSwitch.request(useNumberParts);
});
input.addEventListener('input', () => {
  partsDraft = undefined;
  pendingSplitSource = undefined;
  if (quickWhole.hidden) showNumberParts();
  clearValidation();
});
for (const field of [numberBody, numberDigit]) {
  field.addEventListener('input', () => {
    if (field === numberBody) pendingSplitSource = undefined;
    syncNumberFromParts();
    clearValidation();
  });
}
for (const field of [input, numberBody, numberDigit]) {
  field.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    if (field === numberBody) numberDigit.focus();
    else field.form.requestSubmit();
  });
}
byId('clear-input').addEventListener('click', () => {
  input.value = '';
  partsDraft = undefined;
  pendingSplitSource = undefined;
  cardValidation.syncFullNumber();
  clearValidation();
  input.focus();
});

renderLocale();
import('./stats.js?v=site').then(module => {
  publicStats = module;
  module.renderStats(locale);
  return module.loadStats();
}).catch(() => {});
selectMode(mode);
nextCard();
loadCardRules();
