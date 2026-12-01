const resultIcons = {ok: 'done', issue: 'failed', review: 'search', more: 'info', info: 'info', unavailable: 'refresh'};

export function setResultMark(mark, kind) {
  mark.dataset.resultKind = kind;
  mark.classList.toggle('success-mark', kind === 'ok');
  mark.classList.toggle('failure-mark', kind === 'issue');
  mark.firstElementChild.setAttribute('href', '#icon-' + resultIcons[kind]);
}

function addResultMark(label, kind, statusLabel) {
  const svgNamespace = 'http://www.w3.org/2000/svg';
  const icon = document.createElementNS(svgNamespace, 'svg');
  const glyph = document.createElementNS(svgNamespace, 'use');
  icon.classList.add('icon', 'result-mark');
  if (statusLabel) {
    icon.setAttribute('role', 'img');
    icon.setAttribute('aria-label', statusLabel);
  } else {
    icon.setAttribute('aria-hidden', 'true');
  }
  icon.append(glyph);
  setResultMark(icon, kind);
  label.prepend(icon);
}

const resultText = {
  'zh-HK': {
    issue: '須修正', review: '須覆核', more: '須補充資料', ok: '已核對', info: '資料',
    empty: '尚未輸入任何核對資料。', unavailable: '核對工具暫時未能處理資料。',
    needsReview: count => count + ' 項需要檢視',
    checkBirthplace: '號碼字首與出生地符號的組合不常見', addDetails: '須補充資料', complete: '核對完成', goTo: '返回欄位',
  },
  en: {
    issue: 'Needs correction', review: 'Needs review', more: 'More details needed', ok: 'Checked', info: 'Information',
    empty: 'No card details entered.', unavailable: 'The checker couldn’t process these details.',
    needsReview: count => count + (count === 1 ? ' item to review' : ' items to review'),
    checkBirthplace: 'Unusual combination of prefix and birthplace symbol', addDetails: 'More details needed',
    complete: 'Checks complete', goTo: 'Go to field',
  },
};

const cardLabels = {
  examplePrefix: ['例：', 'e.g. '],
  heading: ['核對身份證資料', 'Check identity card details'],
  intro: ['檢查輸入資料的格式及一致性', 'Checks the format and consistency of the details you enter.'],
  numberIntro: ['檢查號碼格式及校驗碼', 'Checks the number format and check digit.'],
  scope: ['核對範圍', 'Check scope'],
  whole: ['整張證件', 'Whole card'],
  numberOnly: ['只查號碼', 'Number only'],
  onDevice: ['資料僅在本機核對，不會上傳', 'Your entries stay on this device and are never uploaded'],
  number: ['身份證號碼', 'HKID number'],
  kind: ['卡種', 'Card type'],
  typePrompt: ['選擇卡種', 'Select the card type'],
  permanent: ['香港永久性居民身份證', 'Hong Kong permanent identity card'],
  resident: ['香港居民身份證', 'Hong Kong identity card'],
  symbols: ['證件符號', 'Card symbols'],
  numberFormats: ['例：A123456(3) 或 A1234563', 'e.g. A123456(3) or A1234563'],
  english: ['英文姓名', 'English name'],
  chinese: ['中文姓名', 'Chinese name'],
  codes: ['中文姓名電碼', 'Chinese commercial codes'],
  codesHint: ['每組 4 位數字，以空格分隔', '4 digits per group, separated by spaces'],
  birth: ['出生日期', 'Date of birth'],
  birthFormat: ['日-月-年，例：15-01-1990', 'DD-MM-YYYY, e.g. 15-01-1990'],
  birthFormats: ['出生日期格式', 'Date of birth formats'],
  birthHint: ['亦可只填月-年或年份。', 'You can also enter the month and year, or just the year.'],
  pickBirth: ['選擇出生日期', 'Choose date of birth'],
  pickFirst: ['選擇首次登記年月', 'Choose first registration month'],
  pickIssued: ['選擇本證登記日期', 'Choose this card’s registration date'],
  first: ['首次登記年月', 'First registration'],
  firstFormat: ['月-年，例：06-01', 'MM-YY, e.g. 06-01'],
  issued: ['本證登記日期', 'Date of registration'],
  issuedFormat: ['日-月-年，例：01-06-20', 'DD-MM-YY, e.g. 01-06-20'],
  submit: ['核對資料', 'Check details'],
  clear: ['清除', 'Clear'],
  results: ['核對結果', 'Check results'],
  waitingHint: ['提交核對後即可查看結果。', 'Run a check to see the results here.'],
};

export function initCardValidation({getCore, referenceDate, motionAllowed, stackedResults, resizeWithGlass, fadeInPanel, createSwitchFade, onScopeChange}) {
  const panel = document.getElementById('panel-validate');
  const scopeControl = panel.querySelector('.check-scope');
  const scopeButtons = scopeControl.querySelectorAll('[data-check-scope]');
  const workspace = panel.querySelector('.validation-workspace');
  const form = document.getElementById('card-details-form');
  const birthFormatHelp = form.querySelector('.birth-format-help');
  const fields = [...form.querySelectorAll('input[name], select[name], textarea[name]')];
  const fieldOrder = new Map(fields.map((field, index) => [field.name, index]));
  const number = form.elements.namedItem('number');
  const symbols = form.elements.namedItem('symbols');
  const cardType = form.elements.namedItem('kind');
  const quickNumber = document.getElementById('number-input');
  const findings = document.getElementById('card-findings');
  const problem = document.getElementById('card-error');
  const [problemMark, problemText] = problem.children;
  const check = document.getElementById('card-submit');
  const clear = document.getElementById('card-clear');
  const live = document.getElementById('live-feedback');
  const dateControls = [];
  const originalDescriptions = new Map();
  let locale = document.documentElement.lang;
  let ready = false;
  let rules;
  let result = null;
  let pickedRegistrationDates = {};
  let scopeResize;
  let scopeReveal;
  const scopeSwitch = createSwitchFade(() => panel.dataset.scope, () => [workspace], changeScope);

  function cancelScopeMotion() {
    scopeResize?.cancel();
    scopeReveal?.cancel();
  }
  motionAllowed.addEventListener('change', () => {
    if (!motionAllowed.matches) cancelScopeMotion();
  });

  function values() {
    // Keep the chosen century for comparisons while displaying the printed format.
    return {...Object.fromEntries(new FormData(form)), ...pickedRegistrationDates};
  }

  function syncCardType() {
    const hidden = symbols.value.trim() === '';
    cardType.closest('label').hidden = hidden;
    cardType.disabled = hidden;
  }
  syncCardType();

  function syncDatePickers() {
    const today = referenceDate();
    const dates = rules?.datePickerValues(values(), today);
    for (const control of dateControls) {
      const {picker, field} = control;
      picker.max = picker.type === 'month' ? today.slice(0, 7) : today;
      if (!dates) continue;
      control.selection = dates[field.name];
      if (picker.value !== control.selection) picker.value = control.selection;
    }
  }

  for (const picker of form.querySelectorAll('[data-card-picker]')) {
    const supported = picker.type === picker.getAttribute('type');
    picker.closest('[data-picker-control]').hidden = !supported;
    if (!supported) continue;
    const field = form.elements.namedItem(picker.dataset.cardPicker);
    const control = {picker, field, selection: ''};
    dateControls.push(control);
    function acceptSelection() {
      if (picker.validity.badInput || picker.value === control.selection) return;
      // A native day or month is a local calendar value, with no time zone conversion.
      const parts = picker.value.split('-').reverse();
      if (field.name !== 'birth') {
        delete pickedRegistrationDates[field.name];
        if (picker.value) {
          pickedRegistrationDates[field.name] = parts.join('-');
          parts[parts.length - 1] = parts.at(-1).slice(-2);
        }
      }
      field.value = parts.join('-');
      control.selection = picker.value;
      syncDatePickers();
      invalidate();
    }
    picker.addEventListener('input', acceptSelection);
    picker.addEventListener('change', acceptSelection);
    picker.addEventListener('focus', syncDatePickers);

    function showPicker() {
      if (!picker.showPicker) return false;
      try {
        picker.showPicker();
        return true;
      } catch {
        // A browser can restrict this API in embedded views. Native activation still works.
        return false;
      }
    }
    // Touch activates the real native input. Desktop date editors may open only on their indicator.
    picker.addEventListener('click', () => {
      if (matchMedia('(pointer: fine)').matches) showPicker();
    });
    picker.addEventListener('keydown', event => {
      if ((event.key === 'Enter' || event.key === ' ') && showPicker()) event.preventDefault();
    });
  }
  syncDatePickers();

  function updateActions() {
    check.disabled = !ready || !rules;
    clear.hidden = !fields.some(field => !field.disabled && field.value.length);
  }

  function clearFieldErrors() {
    for (const field of form.querySelectorAll('[aria-invalid]')) {
      field.removeAttribute('aria-invalid');
      field.removeAttribute('aria-errormessage');
    }
    for (const [control, description] of originalDescriptions) {
      if (description) control.setAttribute('aria-describedby', description);
      else control.removeAttribute('aria-describedby');
    }
    originalDescriptions.clear();
  }

  function invalidate() {
    result = null;
    problem.hidden = true;
    findings.hidden = true;
    findings.replaceChildren();
    clearFieldErrors();
    live.textContent = '';
    updateActions();
  }

  function goToField(fieldName) {
    form.elements.namedItem(fieldName).focus();
  }

  function showProblem(error, announce) {
    result = {error};
    problemText.textContent = resultText[locale][error];
    setResultMark(problemMark, error === 'empty' ? 'more' : 'unavailable');
    problem.hidden = false;
    if (!announce) return;
    if (stackedResults.matches) {
      // The browser can still scroll the focused submit button into view.
      requestAnimationFrame(() => {
        if (problem.getClientRects().length) problem.scrollIntoView({block:'nearest'});
      });
    } else if (error === 'empty') goToField('chinese');
  }

  function renderResult({announce = false} = {}) {
    const copy = resultText[locale];
    const focusedJumpIndex = [...findings.querySelectorAll('button')].indexOf(document.activeElement);
    problem.hidden = true;
    findings.replaceChildren();
    findings.hidden = true;
    clearFieldErrors();
    if (!result) return;
    if (result.error) {
      showProblem(result.error, announce);
      return;
    }

    let rows;
    try {
      rows = rules.checkCardDetails(result.values, getCore(), {locale, referenceDate: result.referenceDate});
    } catch {
      showProblem('unavailable', announce);
      return;
    }
    if (!rows.length) {
      showProblem('empty', announce);
      return;
    }

    const headline = document.createElement('h3');
    headline.className = 'result-message';
    const headlineText = document.createElement('span');
    headlineText.dataset.localeText = '';
    const issues = rows.filter(row => row.kind === 'issue').length;
    const reviews = rows.filter(row => row.kind === 'review');
    const allPassed = rows.every(row => row.kind === 'ok' || row.kind === 'info');
    if (issues) headlineText.textContent = copy.needsReview(issues + reviews.length);
    else if (reviews.length === 1 && reviews[0].field === 'symbols') headlineText.textContent = copy.checkBirthplace;
    else if (reviews.length) headlineText.textContent = copy.needsReview(reviews.length);
    else if (rows.some(row => row.kind === 'more')) headlineText.textContent = copy.addDetails;
    else headlineText.textContent = copy.complete;
    const headlineKind = issues ? 'issue' : reviews.length ? 'review' : allPassed ? 'ok' : 'more';
    addResultMark(headline, headlineKind);
    headline.append(headlineText);
    findings.append(headline);

    const list = document.createElement('ul');
    list.className = 'card-finding-list';
    const errorIds = new Map();
    rows.sort((a, b) => (fieldOrder.get(a.field) ?? fields.length) - (fieldOrder.get(b.field) ?? fields.length));
    for (const row of rows) {
      const item = document.createElement('li');
      item.className = 'card-finding result-message';
      item.dataset.field = row.field;
      item.dataset.kind = row.kind;
      addResultMark(item, row.kind, copy[row.kind]);
      const content = document.createElement('div');
      const label = document.createElement('b');
      label.dataset.localeText = '';
      label.textContent = row.label;
      const detail = document.createElement('p');
      detail.dataset.localeText = '';
      detail.textContent = row.detail;
      if (row.kind === 'issue') {
        const ids = errorIds.get(row.field) ?? [];
        detail.id = `card-issue-${row.field}${ids.length ? '-' + (ids.length + 1) : ''}`;
        ids.push(detail.id);
        errorIds.set(row.field, ids);
      }
      content.append(label, detail);
      if (row.kind !== 'ok' && row.kind !== 'info') {
        const jump = document.createElement('button');
        jump.type = 'button';
        const jumpLabel = document.createElement('span');
        jumpLabel.dataset.localeText = '';
        jumpLabel.textContent = copy.goTo;
        jump.append(jumpLabel);
        jump.setAttribute('aria-label', copy.goTo + ' · ' + row.label);
        jump.addEventListener('click', () => goToField(row.field));
        content.append(jump);
      }
      item.append(content);
      list.append(item);
    }
    findings.append(list);
    for (const [field, [primaryError, ...additionalErrors]] of errorIds) {
      for (const control of form.querySelectorAll(`[name="${field}"], [data-card-picker="${field}"]`)) {
        control.setAttribute('aria-invalid', 'true');
        control.setAttribute('aria-errormessage', primaryError);
        // aria-errormessage points to one visible reason. Include any others in the description.
        if (additionalErrors.length) {
          const description = control.getAttribute('aria-describedby');
          originalDescriptions.set(control, description);
          control.setAttribute('aria-describedby', [description, ...additionalErrors].filter(Boolean).join(' '));
        }
      }
    }
    findings.hidden = false;
    // Relocalizing the same submission rebuilds its buttons in the same result order.
    if (focusedJumpIndex >= 0) list.querySelectorAll('button')[focusedJumpIndex]?.focus({preventScroll: true});
    if (announce) {
      live.textContent = headlineText.textContent;
      if (stackedResults.matches) findings.scrollIntoView({block:'start'});
    }
  }

  function checkFull() {
    if (!ready || !rules) return;
    result = {values:values(), referenceDate:referenceDate()};
    renderResult({announce:true});
  }

  function syncQuickNumber(edited = false) {
    if (!edited && quickNumber.value === number.value) return;
    quickNumber.value = number.value;
    // The original number checker owns its result and pending submissions.
    quickNumber.dispatchEvent(new Event('input', {bubbles:true}));
  }

  function syncFullNumber() {
    if (number.value === quickNumber.value) return;
    number.value = quickNumber.value;
    invalidate();
  }

  function changeScope(scope) {
    if (panel.dataset.scope === scope) return;
    // Start a reversal at the height currently on screen, before releasing the previous animation.
    const previousHeight = motionAllowed.matches ? workspace.getBoundingClientRect().height : 0;
    cancelScopeMotion();
    if (scope === 'quick') syncQuickNumber();
    else syncFullNumber();
    panel.dataset.scope = scope;
    for (const button of scopeButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.checkScope === scope));
    }
    live.textContent = '';
    onScopeChange();
    scopeResize = resizeWithGlass(scopeControl, workspace, previousHeight);
    scopeReveal = fadeInPanel(workspace);
  }

  function setLocale(nextLocale) {
    locale = nextLocale;
    const language = locale === 'en' ? 1 : 0;
    for (const el of panel.querySelectorAll('[data-card-i18n]')) el.textContent = cardLabels[el.dataset.cardI18n][language];
    const prefix = cardLabels.examplePrefix[language];
    for (const field of panel.querySelectorAll('[data-example]')) field.placeholder = prefix + field.dataset.example;
    for (const el of panel.querySelectorAll('[data-card-aria]')) el.setAttribute('aria-label', cardLabels[el.dataset.cardAria][language]);
    updateActions();
    if (result) renderResult();
  }

  for (const button of scopeButtons) {
    button.addEventListener('click', () => scopeSwitch.request(button.dataset.checkScope));
  }
  document.addEventListener('pointerdown', event => {
    if (birthFormatHelp.open && !birthFormatHelp.contains(event.target)) birthFormatHelp.open = false;
  });
  birthFormatHelp.addEventListener('focusout', event => {
    if (!birthFormatHelp.contains(event.relatedTarget)) birthFormatHelp.open = false;
  });
  birthFormatHelp.addEventListener('keydown', event => {
    if (event.key === 'Escape' && birthFormatHelp.open) {
      birthFormatHelp.open = false;
      event.preventDefault();
    }
  });
  form.addEventListener('input', event => {
    if (event.target.hasAttribute('data-card-picker')) return;
    if (event.target === symbols) syncCardType();
    if (['birth', 'first', 'issued'].includes(event.target.name)) {
      delete pickedRegistrationDates[event.target.name];
      syncDatePickers();
    }
    invalidate();
    if (event.target === number) syncQuickNumber(true);
  });
  form.addEventListener('submit', event => { event.preventDefault(); checkFull(); });
  form.addEventListener('keydown', event => {
    if (event.target.tagName === 'TEXTAREA' && event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
  clear.addEventListener('click', () => {
    form.reset();
    pickedRegistrationDates = {};
    syncCardType();
    syncDatePickers();
    invalidate();
    syncQuickNumber();
    goToField('chinese');
    onScopeChange();
  });

  return {
    setLocale, syncFullNumber,
    setRules(value) {
      rules = value;
      syncDatePickers();
      updateActions();
    },
    setReady(value) {
      ready = value;
      updateActions();
    },
  };
}
