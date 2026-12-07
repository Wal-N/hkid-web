const fields = {
  number: ['身份證號碼', 'HKID number'],
  kind: ['卡種', 'Card type'],
  symbols: ['證件符號', 'Card symbols'],
  chinese: ['中文姓名', 'Chinese name'],
  english: ['英文姓名', 'English name'],
  chineseSurname: ['中文姓氏', 'Chinese surname'],
  chineseGiven: ['中文名字', 'Chinese given names'],
  englishSurname: ['英文姓氏', 'English surname'],
  englishGiven: ['英文名字', 'English given names'],
  codes: ['中文姓名電碼', 'Chinese commercial codes'],
  birth: ['出生日期', 'Date of birth'],
  first: ['首次登記年月', 'First registration'],
  issued: ['本證登記日期', 'Date of registration'],
};

const messages = {
  valid: ['ok', '號碼格式正確，校驗碼相符。', 'The number format and check digit match.'],
  invalid: ['issue', '完整號碼由一至兩個英文字母、六位數字及一位校驗碼組成。校驗碼可為 0 至 9 或 A。', 'A full number has one or two letters, six digits and a check digit (0–9 or A).'],
  incorrect: ['issue', '校驗碼不符。按號碼主體計算，校驗碼應為 {value}。', 'The check digit does not match. The number body gives a check digit of {value}.'],
  missing: ['more', '缺少校驗碼。按號碼主體計算，校驗碼為 {value}。', 'The check digit is missing. The calculated digit is {value}.'],
  nameFormat: ['ok', '姓名的格式及長度符合要求。', 'The name meets the format and length requirements.'],
  chineseScript: ['issue', '中文姓名須包含漢字。', 'The Chinese name must contain a Chinese character.'],
  chineseCharacters: ['issue', '中文姓名含有不支援的字元「{value}」。', 'The Chinese name contains an unsupported character “{value}”.'],
  chineseTooLong: ['issue', '證面中文姓名最多六個字。', 'The printed Chinese name has at most six characters.'],
  englishScript: ['issue', '英文姓名須包含拉丁字母。', 'The English name must contain a Latin letter.'],
  englishCharacters: ['issue', '英文姓名含有不支援的字元「{value}」。', 'The English name contains an unsupported character “{value}”.'],
  englishSurnameMissing: ['issue', '缺少英文姓氏。', 'The English surname is missing.'],
  englishCommas: ['issue', '英文姓名含有多於一個逗號。姓氏與名字之間最多只能使用一個逗號。', 'The English name contains more than one comma. At most one comma can separate the surname and given names.'],
  englishGivenLetters: ['issue', '英文名字須包含拉丁字母。', 'The given names must contain a Latin letter.'],
  englishTooLong: ['issue', '證面英文姓名最多可有 40 個字元，包括空格及逗號。', 'The printed English name has a maximum of 40 characters, including spaces and the comma.'],
  partsValid: ['ok', '所填姓氏與名字符合格式及長度要求。', 'The entered name parts meet the format and length rules.'],
  chinesePartInvalid: ['issue', '此欄位只接受漢字。', 'This field accepts only Chinese characters.'],
  englishPartInvalid: ['issue', '此欄位只接受 A 至 Z 的字母，可用一個空格、句點、直撇號或連字號分隔字母。', 'This field accepts A–Z letters. A single space, period, straight apostrophe or hyphen can separate groups of letters.'],
  kindMatches: ['ok', '所選卡種與居留身份符號 {value} 相符。', 'The selected card type agrees with residence symbol {value}.'],
  kindConflict: ['issue', '所選卡種與居留身份符號 {value} 不符。', 'The selected card type conflicts with residence symbol {value}.'],
  starsLimitedStay: ['issue', 'C 表示登記時居留受限制，與表示符合回港證申領資格的星號有衝突。', 'C indicates limited stay at registration, which conflicts with the re-entry permit eligibility indicated by the stars.'],
  codesValid: ['ok', '每組電碼均為四位數字。', 'Each code has four digits.'],
  codesInvalid: ['issue', '每組電碼須有四位數字，各組以空格分隔。', 'Each code must have four digits, with spaces between codes.'],
  codesTooMany: ['issue', '中文姓名電碼超出六組上限。', 'There are more than six commercial codes.'],
  codesCount: ['issue', '電碼組數與中文姓名字數不符。每個字對應一組電碼。', 'The number of codes differs from the number of characters in the Chinese name. Each character takes one code.'],
  codesMatch: ['ok', '每組四位電碼均與本機參考表中對應的中文字相符。', 'Each four-digit code matches the corresponding Chinese name character in the local reference.'],
  codesMismatch: ['review', '第 {value} 個中文字的電碼與本機參考表不符。', 'The code at position {value} differs from the local reference for that name character.'],
  codesUnknown: ['ok', '每組電碼均為四位數字，組數與姓名字數相符。本機參考表未收錄姓名中的所有字元。', 'Each code has four digits and the number of codes matches the name length. The local reference does not cover every character in this name.'],
  symbolsKnown: ['ok', '符號組合通過核對。{value}。', 'The symbol combination passed the checks. {value}.'],
  symbolMeanings: ['info', '{value}。', '{value}.'],
  symbolsNeedResidence: ['issue', '缺少居留身份符號（A、C、R 或 U）。', 'The residence symbol is missing (A, C, R or U).'],
  symbolsNeedBirthplace: ['issue', '缺少出生地符號（Z、X、W 或 O）。', 'The birthplace symbol is missing (Z, X, W or O).'],
  symbolsNeedNumber: ['more', '須提供有效的身份證號碼，才能核對號碼字首是否與出生地符號相符。', 'A valid HKID number is needed to compare the prefix with the birthplace symbol.'],
  symbolsReview: ['review', '「{prefix}」字首通常用於香港出生登記，但所填符號顯示報稱的出生地在香港以外。{value}。', 'The {prefix} prefix usually comes from Hong Kong birth registration. The symbols indicate a reported birthplace outside Hong Kong. {value}.'],
  symbolsInvalid: ['issue', '證件符號格式無效。', 'The card symbols have an invalid format.'],
  symbolsUnknown: ['issue', '證件符號含有不支援的字元「{value}」。', 'The card symbols contain an unsupported character “{value}”.'],
  symbolsDuplicate: ['issue', '符號 {value} 重複出現。', 'The symbol {value} appears more than once.'],
  symbolsConflict: ['issue', '符號 {value} 與 {prefix} 屬於同一組別，只可使用其中一個。', 'The symbols {value} and {prefix} belong to the same category. Only one can appear.'],
  prefixBirthDate: ['review', '根據現有記錄，「{prefix}」字首在所填出生日期（{value}）時已停止編配。', 'According to the available records, the {prefix} prefix was no longer being assigned by the birth date entered ({value}).'],
  prefixFirstDate: ['review', '所填首次登記年月（{value}）不在「{prefix}」字首已知的首次簽發時段內。', 'The first registration month ({value}) falls outside the recorded first-issue period for the {prefix} prefix.'],
  birthFormat: ['issue', '請用「日-月-年」格式，例：15-01-1990。', 'Use DD-MM-YYYY, for example 15-01-1990.'],
  firstFormat: ['issue', '請用「月-年」格式，例：06-01。', 'Use MM-YY, for example 06-01.'],
  issuedFormat: ['issue', '請用「日-月-年」格式，例：01-06-20。', 'Use DD-MM-YY, for example 01-06-20.'],
  invalidYear: ['issue', '年份不可為 0000。', 'The year cannot be 0000.'],
  invalidMonth: ['issue', '月份須介乎 01 至 12。', 'The month must be between 01 and 12.'],
  invalidDay: ['issue', '該月份的日期須介乎 1 日至 {value} 日。', 'The day must be between 1 and {value} for this month.'],
  shortYear: ['more', '須輸入四位數年份，才能確定日期的先後次序。', 'A four-digit year is needed to determine the order of the dates.'],
  resolvedYear: ['ok', '根據所填資料及今天的日期推算，證面日期只能是 {value}。', 'Given the other dates and today’s date, the printed date can only be {value}.'],
  shortYearOutOfRange: ['issue', '按所填的兩位數年份推算，沒有日期同時符合登記時段及所填日期的先後次序。', 'No matching year gives a date within the registration period and in sequence with the other dates entered.'],
  registrationBeforeScheme: ['issue', '登記年份早於香港開始辦理身份證登記的 1949 年。', 'The registration year is earlier than 1949, when Hong Kong identity card registration began.'],
  partialBirth: ['ok', '所填出生年份或年月格式正確。', 'The birth year or month and year entered have a valid format.'],
  futureDate: ['issue', '日期不可晚於今天。', 'The date is in the future.'],
  firstBeforeBirth: ['issue', '首次登記月份早於出生月份。', 'The first registration month is before the birth month.'],
  issuedBeforeBirth: ['issue', '本證登記日期早於出生日期。', 'The registration date is before the date of birth.'],
  issuedBeforeFirst: ['issue', '本證登記日期早於首次登記月份。', 'The registration date is before the first registration month.'],
  dateOrderValid: ['ok', '格式正確，亦符合所填日期的先後次序。', 'The format is valid and the date fits the order of the dates entered.'],
  monthValid: ['ok', '月份及年份格式正確。', 'The month and year have a valid format.'],
  dateValid: ['ok', '日期有效，格式正確。', 'This is a valid calendar date in the expected format.'],
  starAgeMatches: ['ok', '本證登記當日為 {value} 歲，符合 {prefix} 的年齡範圍。', 'Age at registration was {value}, within the age range for {prefix}.'],
  starUnderAdultAge: ['issue', '本證登記當日為 {value} 歲，未達三星號（***）所要求的 18 歲。', 'Age at registration was {value}. Three stars (***) require an age of at least 18.'],
  starOutsideMinorAge: ['issue', '本證登記當日為 {value} 歲，不在單星號（*）適用的 11 至 17 歲範圍內。', 'Age at registration was {value}. A single star (*) covers ages 11–17.'],
  starTooYoung: ['issue', '按所填出生日期推算，截至今天仍未滿 {value} 歲，登記時未達 {prefix} 的最低年齡。', 'The holder has yet to turn {value} and could not have met the minimum age for {prefix} at registration.'],
  starPastMinorAge: ['issue', '即使按最早可能的登記日期計算，當時亦已年滿 18 歲，超出單星號適用的 11 至 17 歲範圍。', 'Even on the earliest possible registration date, the holder was already 18 or older. A single star covers ages 11–17.'],
  starRangeFits: ['ok', '按所填日期推算，在所有可能的本證登記日期，年齡均符合 {prefix} 的要求。', 'The age falls within the range for {prefix} on every possible registration date.'],
  starNeedsBirth: ['more', '須提供有效的出生日期，才能核對星號是否與登記時的年齡相符。', 'A valid date of birth is needed to check the stars against the age at registration.'],
  starNeedsBirthDate: ['more', '本證登記當日的年齡可能為 {value} 歲。如有完整出生日期，可補充以核對 {prefix}。', 'The possible age range at registration is {value} years. Enter the full birth date if available to check {prefix}.'],
  starNeedsDate: ['more', '缺少本證登記日期，暫時未能確定星號是否與登記時的年齡相符。', 'This card’s registration date is needed to check whether the stars match the age at registration.'],
  starNeedsValidDate: ['more', '須提供有效的本證登記日期，才能核對星號是否與登記時的年齡相符。', 'A valid registration date is needed to check the stars against the age at registration.'],
};

function displayCharacter(character, locale) {
  if (!/[\p{Control}\p{Separator}\p{Default_Ignorable_Code_Point}]/u.test(character)) return character;
  const code = 'U+' + character.codePointAt(0).toString(16).toUpperCase().padStart(4, '0');
  const en = locale === 'en';
  let name = en ? 'invisible character' : '隱藏字元';
  if (/^[\r\n\u2028\u2029]$/u.test(character)) name = en ? 'line break' : '換行';
  else if (character === '\t') name = en ? 'tab' : 'Tab 字元';
  else if (/\p{Space_Separator}/u.test(character)) name = en ? 'space' : '空格';
  return en ? name + ' (' + code + ')' : name + '（' + code + '）';
}

function checkSymbols(parsed, { locale, values, dates, today, canonicalNumber, reviewPrefix }, add) {
  if (parsed.status !== 'valid') {
    if (!parsed.codes?.length) add('symbols', 'symbolsInvalid');
    else if (parsed.status === 'unknown') add('symbols', 'symbolsUnknown', displayCharacter(parsed.codes[0], locale));
    else if (parsed.status === 'duplicate') add('symbols', 'symbolsDuplicate', parsed.codes[0]);
    else add('symbols', 'symbolsConflict', parsed.codes[0], parsed.codes[1]);
    return;
  }
  if (!parsed.canonical) return;
  const codeFor = category => parsed.entries.find(entry => entry.category === category)?.code;
  const residence = codeFor('residence');
  const birthplace = codeFor('birthplace');
  const stars = codeFor('reEntryPermit');
  const findings = [];
  const record = (...finding) => findings.push(finding);
  if (!residence) record('symbols', 'symbolsNeedResidence');
  if (!birthplace) record('symbols', 'symbolsNeedBirthplace');
  const meanings = parsed.entries.map(entry => entry.code + ' ' + entry[locale]);
  const detail = parsed.canonical + ' · ' + meanings.join(locale === 'en' ? ', ' : '、');
  const prefixLabel = ['號碼字首與出生地符號', 'Prefix and birthplace symbol'];
  if (reviewPrefix) record('symbols', 'symbolsReview', detail, reviewPrefix, prefixLabel);
  else if (birthplace && values.number && !canonicalNumber) record('number', 'symbolsNeedNumber', '', '', prefixLabel);
  if (stars) {
    if (residence === 'C') record('symbols', 'starsLimitedStay', '', '', ['星號與居留身份', 'Stars and residence status']);
    checkStarAge(stars, dates, today, values, record);
  }
  if (values.kind && residence) {
    const matches = (values.kind === 'permanent') === (residence === 'A');
    record('kind', matches ? 'kindMatches' : 'kindConflict', residence);
  }

  // Show the decoded symbols even when the other checks are incomplete. A birthplace review already includes the meanings.
  const complete = findings.every(([, message]) => messages[message][0] === 'ok');
  if (complete) add('symbols', 'symbolsKnown', detail);
  else if (!reviewPrefix) add('symbols', 'symbolMeanings', detail, '', ['證件符號解釋', 'Symbol meanings']);
  for (const finding of findings) {
    const [field, message] = finding;
    if (!complete && field === 'symbols' && messages[message][0] === 'ok') continue;
    add(...finding);
  }
}

function daysInMonth(month, year) {
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][Number(month) - 1];
}

function parseDate(value, field) {
  const monthly = field === 'first';
  const text = value.normalize('NFKC');
  const raw = monthly ? text.replace(/^\((.*)\)$/, '$1').trim() : text;
  const match = monthly ? /^(\d{2})[-/](\d{2}|\d{4})$/.exec(raw)
    : /^(\d{2})[-/](\d{2})[-/](\d{2}|\d{4})$/.exec(raw);
  if (!match) return { error: field + 'Format' };
  const day = monthly ? '01' : match[1];
  const month = monthly ? match[1] : match[2];
  const year = match.at(-1);
  const short = year.length === 2;
  const fullYear = Number(year);
  // For YY = 00, 29 February remains possible until the century is known.
  const lastDay = daysInMonth(month, fullYear);
  if (year === '0000') return { error: 'invalidYear' };
  if (!lastDay) return { error: 'invalidMonth' };
  if (Number(day) < 1 || Number(day) > lastDay) return { error: 'invalidDay', lastDay };
  if (short) return { shortDate: year + '-' + month + '-' + day };
  return { iso: year + '-' + month + '-' + day };
}

function parseBirth(value) {
  const partial = /^(?:(\d{2})[-/])?(\d{4})$/.exec(value.normalize('NFKC'));
  if (!partial) return parseDate(value, 'birth');
  const [, month, year] = partial;
  if (year === '0000') return { error: 'invalidYear' };
  if (month && (month < '01' || month > '12')) return { error: 'invalidMonth' };
  const start = year + '-' + (month || '01') + '-01';
  const endMonth = month || '12';
  const lastDay = daysInMonth(endMonth, Number(year));
  return { start, end: year + '-' + endMonth + '-' + lastDay };
}

function possibleDates(shortDate, earliest, latest) {
  const suffix = Number(shortDate.slice(0, 2));
  const firstYear = Number(earliest.slice(0, 4));
  const lastYear = Number(latest.slice(0, 4));
  const firstMatch = firstYear + (suffix - firstYear % 100 + 100) % 100;
  const matches = [];
  for (let year = firstMatch; year <= lastYear; year += 100) {
    // The initial format check already ruled out all impossible dates except 29 February in xx00.
    if (shortDate === '00-02-29' && year % 400 !== 0) continue;
    const iso = String(year).padStart(4, '0') + shortDate.slice(2);
    if (iso >= earliest && iso <= latest) matches.push(iso);
  }
  return matches;
}

// Hong Kong identity card registration began in 1949 (Immigration Department annual report).
const schemeStart = '1949-01-01';

function resolveCardDates(values, today) {
  const parsed = {};
  for (const field of ['birth', 'first', 'issued']) {
    const value = values[field]?.trim();
    if (value) parsed[field] = field === 'birth' ? parseBirth(value) : parseDate(value, field);
  }
  // A two-digit year on its own leaves the century open. The other dates can
  // resolve it when there is only one calendar date consistent with the known bounds.
  const birth = parsed.birth?.iso || parsed.birth?.start;
  const earliest = birth && birth > schemeStart && birth <= today ? birth : schemeStart;
  const hasAnchor = Boolean(birth && birth <= today) ||
    [parsed.first?.iso, parsed.issued?.iso].some(date => date >= earliest && date <= today);
  const firstStart = earliest.slice(0, 7) + '-01';
  let firstOptions = parsed.first?.shortDate ? possibleDates(parsed.first.shortDate, firstStart, today) : [];
  const first = parsed.first?.iso || firstOptions[0];
  const issueStart = first && first > earliest && first <= today ? first : earliest;
  const issueOptions = parsed.issued?.shortDate ? possibleDates(parsed.issued.shortDate, issueStart, today) : [];
  const latestIssue = parsed.issued?.iso || issueOptions.at(-1);
  if (latestIssue && latestIssue >= earliest && latestIssue <= today) {
    firstOptions = firstOptions.filter(date => date <= latestIssue);
  }
  const uniqueRegistrationPair = firstOptions.length === 1 && issueOptions.length === 1;
  for (const [field, date] of Object.entries(parsed)) {
    if (!date.shortDate) continue;
    const options = field === 'first' ? firstOptions : issueOptions;
    if (field === 'birth' || options.length > 1) date.error = 'shortYear';
    else if (!options.length) date.error = 'shortYearOutOfRange';
    else if (!hasAnchor && !uniqueRegistrationPair) date.error = 'shortYear';
    else [date.iso] = options;
  }
  return parsed;
}

// A native control can represent only a complete day or month with a known century.
export function datePickerValues(values, today) {
  const {birth, first, issued} = resolveCardDates(values, today);
  return { birth: birth?.iso ?? '', first: first?.iso?.slice(0, 7) ?? '', issued: issued?.iso ?? '' };
}

function checkDates(values, today, add) {
  const dates = {};
  const parsed = resolveCardDates(values, today);
  for (const [field, date] of Object.entries(parsed)) {
    const monthly = field === 'first';
    if (date.start) {
      if (date.start > today) add(field, 'futureDate');
      else {
        dates.birthRange = { start: date.start, end: date.end > today ? today : date.end };
        add(field, 'partialBirth');
      }
      continue;
    }
    const { error, iso } = date;
    if (error) {
      add(field, error, date.lastDay);
    } else if (iso > today) {
      add(field, 'futureDate');
    } else if (field !== 'birth' && iso < schemeStart) {
      add(field, 'registrationBeforeScheme');
    } else {
      const month = iso.slice(0, 7);
      const start = dates.birth || dates.birthRange?.start;
      if (monthly && start && month < start.slice(0, 7)) add(field, 'firstBeforeBirth');
      else if (field === 'issued' && start && iso < start) add(field, 'issuedBeforeBirth');
      else if (field === 'issued' && dates.first && month < dates.first.slice(0, 7)) add(field, 'issuedBeforeFirst');
      else {
        dates[field] = iso;
        if (date.shortDate) {
          const [year, month, day] = iso.split('-');
          add(field, 'resolvedYear', monthly ? month + '-' + year : day + '-' + month + '-' + year);
        } else if (field !== 'birth' && (dates.birth || (field === 'issued' && dates.first))) add(field, 'dateOrderValid');
        else add(field, monthly ? 'monthValid' : 'dateValid');
      }
    }
  }
  if (dates.birthRange && dates.first) {
    // The holder must have been born by the end of the first registration month.
    const [year, month] = dates.first.split('-');
    const firstMonthEnd = `${year}-${month}-${daysInMonth(month, Number(year))}`;
    if (firstMonthEnd < dates.birthRange.end) dates.birthRange.end = firstMonthEnd;
  }
  return dates;
}

const starAgeLabel = ['星號與登記時的年齡', 'Stars and age at registration'];

function ageOn(birth, day) {
  // ISO month/day order gives a 29 February birthday its anniversary on 1 March in common years.
  return Number(day.slice(0, 4)) - Number(birth.slice(0, 4)) - Number(day.slice(5) < birth.slice(5));
}

function checkStarAge(stars, dates, today, values, add) {
  const start = dates.birth || dates.birthRange?.start;
  const end = dates.birth || dates.birthRange?.end;
  if (!start) {
    add('birth', 'starNeedsBirth', '', '', starAgeLabel);
    return;
  }
  const minimum = stars === '***' ? 18 : 11;
  const maximum = stars === '***' ? Infinity : 17;
  if (dates.issued) {
    const minAge = Math.max(0, ageOn(end, dates.issued));
    const maxAge = ageOn(start, dates.issued);
    const age = minAge === maxAge ? minAge : minAge + '–' + maxAge;
    if (minAge >= minimum && maxAge <= maximum) add('symbols', 'starAgeMatches', age, stars, starAgeLabel);
    else if (maxAge < minimum || minAge > maximum) {
      add('symbols', stars === '***' ? 'starUnderAdultAge' : 'starOutsideMinorAge', age, stars, starAgeLabel);
    }
    else add('birth', 'starNeedsBirthDate', age, stars, starAgeLabel);
    return;
  }
  const latestAge = ageOn(start, today);
  const earliestAge = ageOn(end, dates.first ?? schemeStart);
  if (latestAge < minimum) {
    add('symbols', 'starTooYoung', minimum, stars, starAgeLabel);
  } else if (stars === '*' && earliestAge >= 18) {
    add('symbols', 'starPastMinorAge', '', '', starAgeLabel);
  } else if (values.issued || (values.first && !dates.first)) {
    add('issued', 'starNeedsValidDate', '', '', starAgeLabel);
  } else if (earliestAge >= minimum && (stars === '***' || latestAge < 18)) {
    add('symbols', 'starRangeFits', '', stars, starAgeLabel);
  } else {
    add('issued', 'starNeedsDate', '', '', starAgeLabel);
  }
}

const hongKongDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Hong_Kong', year: 'numeric', month: '2-digit', day: '2-digit',
});

function checkStructuredNames(input, core, add) {
  const { chineseSurname = '', chineseGiven = '', englishSurname = '', englishGiven = '' } = input;
  if (!chineseSurname && !chineseGiven && !englishSurname && !englishGiven) return '';
  const result = core.checkNameParts(chineseSurname, chineseGiven, englishSurname, englishGiven);
  for (const language of ['chinese', 'english']) {
    const surname = language + 'Surname';
    const given = language + 'Given';
    if (!input[surname] && !input[given]) continue;
    const group = fields[language];
    if (result[language]) {
      add(input[surname] ? surname : given, 'partsValid', '', '', group);
      continue;
    }
    const missingSurname = language === 'english' && !input[surname];
    if (missingSurname) add(surname, 'englishSurnameMissing');
    if (!result[surname + 'Valid']) add(surname, language + 'PartInvalid');
    if (!result[given + 'Valid']) add(given, language + 'PartInvalid');
    if (!missingSurname && result[surname + 'Valid'] && result[given + 'Valid']) {
      add(input[given] ? given : surname, language + 'TooLong', '', '', group);
    }
  }
  return result.chinese ? chineseSurname + chineseGiven : '';
}

export function checkCardDetails(input, core, { locale = 'zh-HK', referenceDate = hongKongDate.format(new Date()) } = {}) {
  const language = locale === 'en' ? 1 : 0;
  const rows = [];
  const values = Object.fromEntries(Object.keys(fields).filter(field => field !== 'symbols').map(field => [field, (input[field] ?? '').trim()]));
  function add(field, message, value = '', prefix = '', label = fields[field]) {
    const [kind, zh, en] = messages[message];
    const detail = (language === 0 ? zh : en).replace('{value}', () => value).replace('{prefix}', () => prefix);
    rows.push({ field, kind, label: label[language], detail });
  }
  let canonicalNumber = '';
  if (values.number) {
    const result = core.validateNumber(input.number);
    add('number', result.status, result.digit);
    if (result.status === 'valid') canonicalNumber = result.number;
    else if (result.status === 'missing') canonicalNumber = core.completeNumber(input.number);
  }
  const parsedSymbols = core.parseSymbols(input.symbols === undefined ? '' : input.symbols);
  const marks = parsedSymbols.canonical ?? '';
  const namesInParts = ['chineseSurname', 'chineseGiven', 'englishSurname', 'englishGiven'].some(key => Object.hasOwn(input, key));
  const chinese = namesInParts ? checkStructuredNames(input, core, add) : values.chinese;
  const hasChinese = /\p{Script=Han}/u.test(chinese);
  const invalidChineseCharacter = chinese.match(/[^\p{Script=Han}\p{Mark}\s·・‧'’-]/u)?.[0];
  // Fold fullwidth digits without expanding symbols such as ⑪ into multiple digits.
  const codes = values.codes.replace(/[０-９]/g, digit => digit.normalize('NFKC'));
  const printed = core.checkPrintedFields(
    hasChinese && !invalidChineseCharacter ? chinese : '', canonicalNumber, marks, namesInParts ? '' : values.english.normalize('NFC'), codes,
  );
  if (!namesInParts && values.chinese) {
    if (!hasChinese) add('chinese', 'chineseScript');
    else if (invalidChineseCharacter) add('chinese', 'chineseCharacters', displayCharacter(invalidChineseCharacter, locale));
    else add('chinese', printed.nameTooLong ? 'chineseTooLong' : 'nameFormat');
  }
  if (!namesInParts && values.english) {
    const parts = values.english.split(/[,，]/u);
    const [surname, givenNames] = parts;
    const latin = /\p{Script=Latin}/u;
    const invalidEnglishCharacter = values.english.match(/[^\p{Script=Latin}\p{Mark}\p{Dash_Punctuation}\s'‘’ʼ＇.,．，·・‧]/u)?.[0];
    if (!latin.test(values.english)) add('english', 'englishScript');
    else if (!latin.test(surname)) add('english', 'englishSurnameMissing');
    else if (parts.length > 2) add('english', 'englishCommas');
    else if (invalidEnglishCharacter) add('english', 'englishCharacters', displayCharacter(invalidEnglishCharacter, locale));
    else if (givenNames?.trim() && !latin.test(givenNames)) add('english', 'englishGivenLetters');
    else add('english', printed.englishTooLong ? 'englishTooLong' : 'nameFormat');
  }
  if (values.codes) {
    const codeMessages = {
      format: 'codesValid', invalid: 'codesInvalid', tooMany: 'codesTooMany', count: 'codesCount',
      match: 'codesMatch', mismatch: 'codesMismatch', unknown: 'codesUnknown',
    };
    const codeLabels = {
      format: ['電碼格式', 'Code format'],
      unknown: ['電碼格式及組數', 'Code format and count'],
    };
    add('codes', codeMessages[printed.codeStatus], printed.codePosition, '', codeLabels[printed.codeStatus]);
  }
  const prefix = /^[A-Z]+/.exec(canonicalNumber)?.[0];
  const dateFindings = [];
  const dates = checkDates(values, referenceDate, (...args) => dateFindings.push(args));
  checkSymbols(parsedSymbols, {
    locale: language === 0 ? 'zh-HK' : 'en', values, dates, today: referenceDate,
    canonicalNumber, reviewPrefix: printed.birthplaceMismatch ? prefix : '',
  }, add);
  const firstMonth = dates.first?.slice(0, 7) ?? '';
  // With a partial birthday, the series must have closed even before the earliest possible birth.
  const birthForPrefix = parsedSymbols.status === 'valid' ? dates.birth ?? dates.birthRange?.start : undefined;
  const advisory = prefix && (birthForPrefix || firstMonth)
    ? core.checkPrefixDates(canonicalNumber, marks, birthForPrefix ?? '', firstMonth) : {};
  for (const [field, message, value] of dateFindings) {
    if (field === 'birth' && advisory.birthMismatch) add(field, 'prefixBirthDate', values.birth, prefix);
    else if (field === 'first' && advisory.firstMismatch) add(field, 'prefixFirstDate', firstMonth, prefix);
    else add(field, message, value);
  }
  return rows;
}
