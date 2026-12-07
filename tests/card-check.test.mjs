import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { before, test } from 'node:test';
import * as core from '../public/core/api.js';
import { checkCardDetails } from '../public/core/card-check.js';
import initializeWasm from '../public/core/hkid_web_core.js';

before(async () => {
  const binary = await readFile(new URL('../public/core/hkid_web_core_bg.wasm', import.meta.url));
  await initializeWasm({ module_or_path: binary });
  await core.loadCore();
});

const options = { locale: 'en', referenceDate: '2026-11-28' };
const noNumber = () => assert.fail('Number validation called for an empty field');
const check = values => checkCardDetails(values, { ...core, validateNumber: noNumber }, options);
const symbolPassed = rows => rows.some(row => row.field === 'symbols' && row.kind === 'ok');

// Unmodified conformance/hkid-symbols.json from the hkid-utils 1.4.0 release.
const symbolVectors = JSON.parse(await readFile(new URL('./fixtures/hkid-symbols.json', import.meta.url), 'utf8'));
for (const { id, input, expectCanonical } of [...symbolVectors.parseCases, ...symbolVectors.invalidParseCases]) {
  test('whole-card symbol conformance · ' + id, () => {
    const parsed = core.parseSymbols(input);
    if (expectCanonical === undefined) assert.ok(['unknown', 'duplicate', 'conflict'].includes(parsed.status));
    else {
      assert.equal(parsed.status, 'valid');
      assert.equal(parsed.canonical, expectCanonical);
      assert.equal(parsed.entries.map(entry => entry.code).join(''), expectCanonical);
    }
    for (const locale of ['en', 'zh-HK']) {
      const values = { symbols: input };
      if (expectCanonical?.startsWith('*')) {
        values.birth = expectCanonical.startsWith('***') ? '01-01-1990' : '01-01-2005';
        values.issued = '01-01-2020';
      }
      const rows = checkCardDetails(values, core, { ...options, locale });
      if (expectCanonical === '') {
        assert.deepEqual(rows, [], locale + ': an empty symbol set leaves the optional field blank');
        continue;
      }
      const symbolRows = rows.filter(row => row.field === 'symbols');
      assert.ok(symbolRows.length > 0, locale);
      if (expectCanonical === undefined) {
        assert.equal(symbolRows.length, 1, locale);
        assert.equal(symbolRows[0].kind, 'issue', locale);
      } else {
        if (expectCanonical === 'BN') {
          assert.equal(symbolRows.filter(result => result.kind === 'issue').length, 2, locale);
          assert.equal(symbolPassed(rows), false, locale);
        } else {
          assert.ok(rows.every(result => result.kind === 'ok'), locale);
        }
        const row = symbolRows.find(result => result.detail.includes(expectCanonical));
        assert.ok(row, locale + ': missing canonical symbols ' + expectCanonical);
        for (const entry of parsed.entries) assert.ok(row.detail.includes(entry[locale]), row.detail);
      }
      for (const { detail } of symbolRows) {
        if (locale === 'zh-HK') assert.match(detail, /\p{Script=Han}/u);
        else assert.doesNotMatch(detail, /\p{Script=Han}/u);
      }
    }
  });
}

for (const vector of symbolVectors.ageValidationCases) {
  test('whole-card age conformance · ' + vector.id, () => {
    const printedDate = iso => iso.split('-').reverse().join('-');
    const values = { symbols: vector.symbols, birth: printedDate(vector.dateOfBirth), issued: printedDate(vector.referenceDate) };
    for (const locale of ['en', 'zh-HK']) {
      const rows = checkCardDetails(values, core, { locale, referenceDate: vector.referenceDate });
      if (vector.symbols.startsWith('*')) {
        assert.ok(rows.some(row => row.field === 'symbols' && row.kind === 'issue'), locale);
        assert.equal(symbolPassed(rows), false, locale + ': only the stars were supplied');
        const complete = checkCardDetails({ ...values, symbols: vector.symbols + 'AZ' }, core, { locale, referenceDate: vector.referenceDate });
        assert.equal(symbolPassed(complete), vector.expectValid, locale + ': age on the registration date');
        assert.equal(complete.some(row => row.kind === 'issue'), !vector.expectValid, locale);
      } else {
        assert.equal(rows.some(row => row.kind === 'issue'), !vector.expectValid, locale);
      }
    }
  });
}

test('partial forms report only checks supported by the supplied details', () => {
  assert.deepEqual(check({ number: '\t', chinese: '  ' }), []);
  assert.deepEqual(check({ kind: 'permanent' }), []);
  const rows = check({ english: 'CHAN, TAI MAN', chinese: '陳大文', sex: 'M', kind: 'permanent' });
  assert.deepEqual(rows.map(row => [row.field, row.kind]), [['chinese', 'ok'], ['english', 'ok']]);
  for (const row of rows) assert.match(row.detail, /format and length/);
});

test('delegates the original number string to the bundled validator and localizes each outcome', () => {
  const number = '　Ａ 000002 （Ａ） ';
  for (const [status, kind] of [['missing', 'more'], ['incorrect', 'issue'], ['invalid', 'issue'], ['valid', 'ok']]) {
    const validate = value => {
      assert.equal(value, number);
      return { status, digit: 'A', number: 'A000002(A)' };
    };
    const validator = { ...core, validateNumber: validate };
    const [en] = checkCardDetails({ number }, validator, options);
    const [zh] = checkCardDetails({ number }, validator, { ...options, locale: 'zh-HK' });
    assert.equal(en.kind, kind);
    assert.equal(zh.kind, kind);
    assert.equal(en.label, 'HKID number');
    assert.equal(zh.label, '身份證號碼');
    assert.doesNotMatch(en.detail, /\p{Script=Han}/u);
    assert.match(zh.detail, /\p{Script=Han}/u);
    if (status === 'missing' || status === 'incorrect') {
      assert.match(zh.detail, /A/);
      assert.match(en.detail, /A/);
    }
  }
});

test('symbol errors identify the rejected character or conflicting codes in both languages', () => {
  for (const locale of ['en', 'zh-HK']) {
    for (const [symbols, detail] of [['H1', /H/], ['***\nAZ', /U\+000A/], ['zz', /Z/], ['zX', /Z.*X/]]) {
      const [row] = checkCardDetails({ symbols }, core, { ...options, locale });
      assert.equal(row.kind, 'issue');
      assert.match(row.detail, detail);
    }
  }
});

test('reports an overlength name and a prefix/birthplace discrepancy on their respective rows in both languages', () => {
  const values = { number: 'Ｙ１２３４５６（９）', symbols: 'ｘ*** ａ', chinese: '陳一二三四五六',
    birth: '01-01-1990', issued: '01-01-2020' };
  for (const [locale, length, prefix, place] of [
    ['en', /six characters/, /Y prefix/, /Mainland/],
    ['zh-HK', /六個字/, /「Y」字首/, /內地/],
  ]) {
    const rows = checkCardDetails(values, core, { ...options, locale });
    assert.equal(rows.find(row => row.field === 'number').kind, 'ok');
    assert.equal(rows.find(row => row.field === 'chinese').kind, 'issue');
    assert.equal(rows.find(row => row.field === 'symbols').kind, 'review');
    assert.equal(symbolPassed(rows), false);
    assert.match(rows.find(row => row.field === 'chinese').detail, length);
    const symbols = rows.find(row => row.field === 'symbols').detail;
    assert.match(symbols, prefix);
    assert.match(symbols, place);
  }
});

test('the birthplace review accepts valid or incomplete numbers and allows birthplace amendments', () => {
  for (const [number, symbols, numberKind, symbolsKind] of [
    ['Y123456(9)', 'AZ', 'ok', 'ok'],
    ['Y123456(9)', 'AXB', 'ok', 'ok'],
    ['Y123456(9)', 'AZX', 'ok', 'issue'],
    ['Y123456', 'AX', 'more', 'review'],
  ]) {
    const rows = checkCardDetails({ number, symbols }, core, options);
    assert.equal(rows.find(row => row.field === 'number').kind, numberKind);
    assert.equal(rows.find(row => row.field === 'symbols').kind, symbolsKind);
  }
  const malformed = checkCardDetails({ number: 'Y123456(8)', symbols: 'AX' }, core, options);
  assert.equal(malformed.find(row => row.field === 'number').kind, 'issue');
  assert.ok(!malformed.some(row => row.field === 'symbols' && row.kind === 'review'));
  assert.equal(symbolPassed(malformed), false);
});

test('birth-registration series flag births after the series closed and allow late registration and amendments', () => {
  const dates = (birth, marks = '') => core.checkPrefixDates('Y123456(9)', marks, birth, '2021-06');
  assert.deepEqual(dates('2005-04-01'), { birthMismatch: true, firstMismatch: false });
  assert.equal(dates('2005-03-31').birthMismatch, false);
  assert.equal(dates('1988-12-31').birthMismatch, false);
  assert.equal(dates('2005-04-01', '***AZB').birthMismatch, false);
  assert.equal(dates('2005-04-01', 'Q').birthMismatch, false);
  assert.equal(dates('').birthMismatch, false);
  assert.equal(core.checkPrefixDates('Y123456(8)', '', '2005-04-01', '').birthMismatch, false);
});

test('first-issue series use month overlap and preserve exceptions and unknown prefixes', () => {
  const dates = (prefix, first) => {
    const body = prefix + '123456';
    const number = body + '(' + core.validateNumber(body).digit + ')';
    return core.checkPrefixDates(number, '', '', first);
  };
  assert.deepEqual(dates('F', '2020-01'), { birthMismatch: false, firstMismatch: true });
  assert.equal(dates('F', '2020-02').firstMismatch, false);
  assert.equal(dates('F', '2026-07').firstMismatch, false);
  assert.equal(dates('F', '2026-08').firstMismatch, true);
  assert.equal(dates('F', '').firstMismatch, false);
  assert.equal(dates('L', '1990-02').firstMismatch, false);
  assert.equal(dates('BC', '2021-06').firstMismatch, false);
});

test('birth-date advisories use the cutoff for the exact prefix, even without a registration period', () => {
  const dates = (prefix, birth, marks = '', first = '') =>
    core.checkPrefixDates(core.completeNumber(prefix + '123456'), marks, birth, first);
  assert.equal(dates('A', '1983-03-27').birthMismatch, false);
  assert.equal(dates('A', '1983-03-28').birthMismatch, true);
  assert.equal(dates('F', '2026-07-27').birthMismatch, true);
  assert.equal(dates('W', '2009-01-01').birthMismatch, false);
  assert.equal(dates('W', '2009-01-02').birthMismatch, true);
  assert.equal(dates('WX', '2009-01-02').birthMismatch, false);

  // A contradictory first registration and a rejected symbol each leave independent checks available.
  assert.deepEqual(dates('A', '1990-01-01', '', '1980-01'), { birthMismatch: true, firstMismatch: true });
  for (const marks of ['AZB', 'Q']) {
    assert.deepEqual(dates('A', '1990-01-01', marks, '2020-01'), { birthMismatch: false, firstMismatch: true });
  }
});

test('checks commercial-code group width without authenticating a name', () => {
  assert.equal(check({ codes: '０００１ 0022' })[0].kind, 'ok');
  for (const codes of ['000', '12345678', '123A', '⑪⑫', '1²3４']) {
    assert.equal(check({ codes })[0].kind, 'issue');
  }
});

test('each supplied component of a printed English name must contain a Latin letter', () => {
  for (const locale of ['en', 'zh-HK']) {
    const verify = english => checkCardDetails({ english }, core, { ...options, locale })[0];
    for (const english of ['---, JOHN', '...，JOHN']) {
      const row = verify(english);
      assert.equal(row.kind, 'issue', english);
      assert.match(row.detail, locale === 'en' ? /surname is missing/ : /缺少英文姓氏/);
    }
    for (const english of ['CHAN, ---', 'CHAN，. . .', 'CHAN, \u0301']) {
      const row = verify(english);
      assert.equal(row.kind, 'issue', english);
      assert.match(row.detail, locale === 'en' ? /given names must contain a Latin letter/ : /英文名字須包含拉丁字母/);
    }
    assert.equal(verify('CHAN').kind, 'ok');
    assert.equal(verify('D’ÁVILA，JOHN').kind, 'ok');
  }
});

test('cross-checks printed name lengths and commercial codes in both languages', () => {
  for (const locale of ['en', 'zh-HK']) {
    const verify = input => checkCardDetails(input, core, { ...options, locale });
    assert.equal(verify({ english: 'A'.repeat(41) })[0].kind, 'issue');
    assert.equal(verify({ english: 'D’ÁVILA, José' })[0].kind, 'ok');
    assert.equal(verify({ english: '陳大文' })[0].kind, 'issue');
    assert.equal(verify({ chinese: '123' })[0].kind, 'issue');
    for (const [chinese, character] of [['陳A', 'A'], ['陳大2', '2'], ['陳😄', '😄']]) {
      const [row] = verify({ chinese });
      assert.equal(row.kind, 'issue');
      assert.ok(row.detail.includes(character));
    }
    assert.match(verify({ english: 'CHAN, TAI\u200bMAN' })[0].detail, /U\+200B/);
    assert.match(verify({ english: 'CHAN大' })[0].detail, /大/);
    for (const english of ['CHAN, TAI2', 'LEE, 陳', ', TAI MAN', '，TAI MAN', 'CHAN, TAI@MAN!', 'CHAN，TAI, MAN']) {
      assert.equal(verify({ english })[0].kind, 'issue');
    }
    for (const english of ["O’CONNOR, Éilis", 'Chan Tai Man', 'TAI‑MAN']) assert.equal(verify({ english })[0].kind, 'ok');
    for (const chinese of ['陳 大 文', '陳𠮷', '陳\u{E0100}文']) assert.equal(verify({ chinese })[0].kind, 'ok');
    assert.equal(verify({ chinese: '陳大文', codes: '７１１５　１１２９　２４２９' }).find(r => r.field === 'codes').kind, 'ok');
    assert.equal(verify({ chinese: '陳大文', codes: '7115 1129' }).find(r => r.field === 'codes').kind, 'issue');
    const [row] = verify({ chinese: '陳大文', codes: '7115 2429 1129' }).filter(r => r.field === 'codes');
    assert.equal(row.kind, 'review');
    assert.match(row.detail, /2/);
    const unknown = verify({ chinese: '陳𠮷', codes: '7115 0001' }).find(r => r.field === 'codes');
    assert.equal(unknown.kind, 'ok');
    assert.match(unknown.detail, locale === 'en' ? /number of codes matches the name length/ : /組數與姓名字數相符/);
    assert.equal(unknown.label, locale === 'en' ? 'Code format and count' : '電碼格式及組數');
  }
});

test('structured names follow the library’s name-part rules in both languages', () => {
  for (const locale of ['en', 'zh-HK']) {
    const verify = values => checkCardDetails(values, core, { ...options, locale });
    assert.deepEqual(verify({ englishSurname: '', englishGiven: '', chineseSurname: '', chineseGiven: '' }), []);
    for (const [values, field, expected] of [
      [{ englishGiven: 'TAI MAN' }, 'englishSurname', 'issue'],
      [{ englishSurname: "O'CONNOR", englishGiven: 'MARY-JANE' }, 'englishSurname', 'ok'],
      [{ englishSurname: 'CHAN', englishGiven: 'TAI--MAN' }, 'englishGiven', 'issue'],
      [{ englishSurname: 'CHAN ' }, 'englishSurname', 'issue'],
      [{ englishSurname: 'D’ÁVILA' }, 'englishSurname', 'issue'],
      [{ englishSurname: 'A'.repeat(37), englishGiven: 'B' }, 'englishSurname', 'ok'],
      [{ englishSurname: 'A'.repeat(38), englishGiven: 'B' }, 'englishGiven', 'issue'],
      [{ chineseGiven: '大文' }, 'chineseGiven', 'ok'],
      [{ chineseSurname: '歐陽', chineseGiven: '𠮷' }, 'chineseSurname', 'ok'],
      [{ chineseSurname: '陳', chineseGiven: '一二三四五六' }, 'chineseGiven', 'issue'],
      [{ chineseSurname: '陳A' }, 'chineseSurname', 'issue'],
      [{ chineseSurname: '陳', chineseGiven: '〇' }, 'chineseGiven', 'issue'],
    ]) {
      const rows = verify(values);
      assert.equal(rows.length, 1);
      assert.equal(rows[0].field, field);
      assert.equal(rows[0].kind, expected, JSON.stringify(values));
      if (locale === 'zh-HK') assert.match(rows[0].detail, /\p{Script=Han}/u);
      else assert.doesNotMatch(rows[0].detail, /\p{Script=Han}/u);
    }
  }
});

test('structured names supply Chinese commercial-code comparisons and ignore inactive name drafts', () => {
  const values = { chineseSurname: '陳', chineseGiven: '大文', englishSurname: 'CHAN', englishGiven: 'TAI MAN',
    chinese: '王小明', english: 'A'.repeat(41), codes: '7115 1129 2429' };
  assert.deepEqual(check(values).map(row => [row.field, row.kind]), [
    ['chineseSurname', 'ok'], ['englishSurname', 'ok'], ['codes', 'ok'],
  ]);
  assert.equal(check({ ...values, codes: '7115 2429 1129' }).find(row => row.field === 'codes').kind, 'review');
});

test('explains known symbols using their canonical order and bilingual meanings', () => {
  const rows = check({ symbols: 'n　ｚ *** a', birth: '01-01-1990', issued: '01-01-2020' });
  const decoded = rows.find(row => row.field === 'symbols' && row.detail.includes('***AZN'));
  assert.ok(decoded);
  assert.equal(decoded.kind, 'ok');
  assert.match(decoded.detail, /\*\*\*AZN/);
  assert.match(decoded.detail, /18/);
  assert.match(decoded.detail, /right of abode/);
  assert.match(decoded.detail, /Hong Kong/);
  assert.match(decoded.detail, /name/i);
});

test('shows decoded symbols separately from checks that need more details or find a conflict', () => {
  for (const locale of ['en', 'zh-HK']) {
    const values = { symbols: 'nbz***a', kind: 'resident' };
    const rows = checkCardDetails(values, core, { ...options, locale });
    const decoded = rows.find(row => row.field === 'symbols' && row.kind === 'info');
    assert.equal(decoded.label, locale === 'en' ? 'Symbol meanings' : '證件符號解釋');
    assert.match(decoded.detail, /^\*\*\*AZBN · /);
    for (const entry of core.parseSymbols(values.symbols).entries) {
      assert.ok(decoded.detail.includes(entry[locale]), entry.code);
    }
    assert.ok(rows.some(row => row.field === 'birth' && row.kind === 'more'));
    assert.ok(rows.some(row => row.field === 'kind' && row.kind === 'issue'));
    assert.equal(symbolPassed(rows), false);
  }
});

test('card type and star checks consume parsed tokens and skip rejected raw input', () => {
  const values = { kind: 'permanent', birth: '15-06-2005', issued: '14-06-2023' };
  const reordered = check({ ...values, symbols: 'z***a' });
  assert.equal(reordered.find(row => row.field === 'kind').kind, 'ok');
  assert.equal(reordered.find(row => row.label === 'Stars and age at registration').kind, 'issue');
  assert.equal(symbolPassed(reordered), false);
  const invalid = check({ ...values, symbols: '***ⒶZ' });
  assert.ok(!invalid.some(row => row.field === 'kind'));
  assert.equal(invalid.find(row => row.field === 'symbols').kind, 'issue');
  assert.ok(!invalid.some(row => row.label === 'Stars and age at registration'));
});

test('compares the printed card title with a single known residency symbol', () => {
  for (const status of ['A', 'R', 'U', 'C']) {
    for (const kind of ['permanent', 'resident']) {
      const rows = check({ kind, symbols: status + 'Z' });
      const finding = rows.find(row => row.field === 'kind');
      const matches = (kind === 'permanent') === (status === 'A');
      assert.equal(finding.kind, matches ? 'ok' : 'issue');
      assert.match(finding.detail, new RegExp('symbol ' + status));
      assert.equal(symbolPassed(rows), matches);
    }
  }
  assert.deepEqual(check({ kind: 'resident', symbols: '' }), []);
  for (const symbols of ['Z', '***Z']) {
    const rows = check({ kind: 'resident', symbols, birth: '01-01-1990', issued: '01-01-2020' });
    assert.ok(rows.some(row => row.field === 'symbols' && row.kind === 'issue'), symbols);
    assert.equal(symbolPassed(rows), false, symbols);
  }
});

test('omits a card type finding when symbols need correction and no residence symbol is available', () => {
  for (const values of [
    { symbols: 'asd' }, { symbols: 'AA' }, { symbols: 'AUC' }, { symbols: 'ADZ' },
    { symbols: '***Z', birth: '15-06-2005', issued: '14-06-2023' },
  ]) {
    const rows = check({ kind: 'permanent', ...values });
    assert.ok(rows.some(row => row.field === 'symbols' && row.kind === 'issue'), values.symbols);
    assert.ok(!rows.some(row => row.field === 'kind'), values.symbols);
  }
});

test('checks the re-entry permit stars against limited stay without requiring a star on other cards', () => {
  for (const symbols of ['*CX', '***CX', 'CZ', '*UZ', 'RZ', 'AZ']) {
    const issues = check({ symbols }).filter(row => row.kind === 'issue');
    assert.equal(issues.length, symbols.endsWith('CX') ? 1 : 0, symbols);
  }
  const rows = check({ symbols: '***CX', birth: '12-05-2010', issued: '12-05-2025' });
  const failures = rows.filter(row => row.field === 'symbols' && row.kind === 'issue');
  assert.equal(failures.length, 2);
  assert.equal(new Set(failures.map(row => row.label)).size, 2);
  assert.equal(symbolPassed(rows), false);
  assert.equal(symbolPassed(check({ symbols: '***CX', birth: '01-01-1990', issued: '01-01-2020' })), false);
});

test('a symbol set needs both residence and birthplace to pass the whole-card check', () => {
  for (const locale of ['en', 'zh-HK']) {
    const verify = values => checkCardDetails(values, core, { ...options, locale });
    for (const symbols of ['Z', 'X', 'W', 'O', 'A', 'C', 'R', 'U', 'BN']) {
      const results = verify({ symbols }).filter(row => row.field === 'symbols' && row.kind !== 'info');
      assert.ok(results.length > 0, symbols);
      assert.ok(results.every(row => row.kind === 'issue'), symbols);
      const detail = results.map(row => row.detail).join(' ');
      if (!/[ACRU]/.test(symbols)) assert.match(detail, locale === 'en' ? /residen/i : /居留/, symbols);
      if (!/[ZXWO]/.test(symbols)) assert.match(detail, locale === 'en' ? /birth/i : /出生地/, symbols);
    }
    for (const status of ['A', 'C', 'R', 'U']) {
      for (const birthplace of ['Z', 'X', 'W', 'O']) {
        const rows = verify({ symbols: status + birthplace });
        assert.ok(rows.every(row => row.kind === 'ok'), status + birthplace);
        assert.equal(symbolPassed(rows), true, status + birthplace);
      }
    }
  }
});

test('stars with missing or unusable dates stay unconfirmed without hiding independent errors', () => {
  for (const [values, field, kind] of [
    [{}, 'birth', 'more'],
    [{ issued: '01-01-2020' }, 'birth', 'more'],
    [{ birth: '31-02-1990', issued: '01-01-2020' }, 'birth', 'issue'],
    [{ birth: '01-01-1990', issued: '31-02-2020' }, 'issued', 'issue'],
    [{ birth: '01-01-1990' }, 'issued', 'more'],
    [{ birth: '2005', issued: '14-06-2023' }, 'birth', 'more'],
  ]) {
    const rows = check({ symbols: '***AZ', ...values });
    assert.ok(rows.some(row => row.field === field && row.kind === kind), JSON.stringify(values));
    assert.equal(symbolPassed(rows), false, JSON.stringify(values));
  }
  const rows = check({ symbols: '***AZ', birth: '01-01-1990', issued: '01-01-2020', codes: 'abc' });
  assert.equal(rows.find(row => row.field === 'codes').kind, 'issue');
  assert.equal(symbolPassed(rows), true);
});

test('reports prefix cutoffs and first-issue periods on the relevant date fields and preserves other errors', () => {
  const findings = values => checkCardDetails(values, core, options);
  const field = (values, name) => findings(values).find(row => row.field === name);
  const y = { number: 'Y123456(9)', birth: '01-04-2005' };
  assert.equal(field(y, 'birth').kind, 'review');
  assert.equal(field({ ...y, birth: '04-2005' }, 'birth').kind, 'review');
  assert.equal(field({ ...y, birth: '2005' }, 'birth').kind, 'ok');
  assert.equal(field({ ...y, symbols: 'B' }, 'birth').kind, 'ok');
  assert.equal(field({ ...y, symbols: '* * *' }, 'birth').kind, 'ok');
  assert.equal(field({ ...y, birth: '31-03-2005' }, 'birth').kind, 'ok');
  const a = { number: 'A123456(3)', birth: '15-01-1990', first: '06-21' };
  for (const locale of ['en', 'zh-HK']) {
    const birth = checkCardDetails(a, core, { ...options, locale }).find(row => row.field === 'birth');
    assert.equal(birth.kind, 'review');
    assert.ok(birth.detail.includes('A') && birth.detail.includes('15-01-1990'));
    assert.match(birth.detail, locale === 'en' ? /assigned/ : /編配/);
  }
  assert.equal(field(a, 'first').kind, 'review');
  assert.match(field(a, 'first').detail, /2021-06/);
  assert.equal(field({ ...a, first: '06-1980' }, 'first').kind, 'issue');
  assert.equal(field({ ...a, number: 'A123456(4)' }, 'first').kind, 'ok');
});

test('malformed dates show one example in the printed format for each field', () => {
  for (const [field, zh, en] of [
    ['birth', '請用「日-月-年」格式，例：15-01-1990。', 'Use DD-MM-YYYY, for example 15-01-1990.'],
    ['first', '請用「月-年」格式，例：06-01。', 'Use MM-YY, for example 06-01.'],
    ['issued', '請用「日-月-年」格式，例：01-06-20。', 'Use DD-MM-YY, for example 01-06-20.'],
  ]) {
    for (const [locale, expected] of [['zh-HK', zh], ['en', en]]) {
      const [row] = checkCardDetails({ [field]: '11-26222' }, core, { ...options, locale });
      assert.equal(row.field, field);
      assert.equal(row.kind, 'issue');
      assert.equal(row.detail, expected);
    }
  }
});

test('checks calendar boundaries, leap centuries and the Hong Kong reference day', () => {
  for (const birth of ['29-02-1900', '31-04-2023', '00-01-2000', '01-00-2000', '01-01-0000', '29-11-2026']) {
    assert.equal(check({ birth })[0].kind, 'issue', birth);
  }
  for (const birth of ['29-02-2000', '28/11/2026']) assert.equal(check({ birth })[0].kind, 'ok', birth);
  assert.match(check({ birth: '29-02-1900' })[0].detail, /1 and 28/);
  assert.match(check({ birth: '13-2000' })[0].detail, /month.*01 and 12/);
  assert.match(check({ first: '11-0000' })[0].detail, /year.*0000/);
  assert.equal(check({ first: '(11-2026)' })[0].kind, 'ok');
  assert.equal(check({ first: '12-2026' })[0].kind, 'issue');
});

test('two-digit years request the century while impossible dates still fail', () => {
  for (const values of [{ first: '(06-01)' }, { issued: '01-06-20' }, { birth: '29-02-00' }]) {
    assert.equal(check(values)[0].kind, 'more');
  }
  assert.equal(check({ issued: '29-02-21' })[0].kind, 'issue');
  const resolved = check({ birth: '13-06-2001', first: '01-20' }).find(row => row.field === 'first');
  assert.equal(resolved.kind, 'ok');
  assert.match(resolved.detail, /01-2020/);
});

test('two printed registration dates resolve together only when there is a unique pair', () => {
  const resolved = check({ first: '(06-01)', issued: '01-06-20' });
  assert.deepEqual(resolved.map(row => [row.field, row.kind]), [['first', 'ok'], ['issued', 'ok']]);
  assert.match(resolved[0].detail, /06-2001/);
  assert.match(resolved[1].detail, /01-06-2020/);

  const ambiguous = checkCardDetails({ first: '01-50', issued: '15-05-51' }, core, {
    ...options, referenceDate: '2051-11-28',
  });
  assert.deepEqual(ambiguous.map(row => [row.field, row.kind]), [['first', 'more'], ['issued', 'more']]);
  const reversed = check({ first: '06-21', issued: '01-06-20' });
  assert.equal(reversed.find(row => row.field === 'issued').kind, 'issue');
});

test('the stars follow the age on this card’s registration day across the 11th and 18th birthdays', () => {
  for (const [issued, stars, expected] of [
    ['14-06-2016', '*', 'issue'], ['15-06-2016', '*', 'ok'],
    ['14-06-23', '*', 'ok'], ['14-06-23', '***', 'issue'],
    ['15-06-23', '*', 'issue'], ['15-06-23', '***', 'ok'],
    ['16-06-2023', '***', 'ok'],
  ]) {
    const rows = check({ symbols: stars + 'AZ', birth: '15-06-2005', issued });
    const age = rows.find(row => row.label === 'Stars and age at registration');
    assert.equal(age.kind, expected, stars + ' ' + issued);
    assert.equal(age.field, 'symbols');
  }
  const noStars = check({ symbols: 'AZ', birth: '15-06-2005', issued: '01-12-2025' });
  assert.ok(noStars.every(row => row.kind === 'ok'));
  assert.ok(!noStars.some(row => row.label === 'Stars and age at registration'));
});

test('a leap-day holder reaches the star age threshold on 1 March in a common year', () => {
  for (const [issued, kind] of [['28-02-2022', 'issue'], ['01-03-2022', 'ok']]) {
    const rows = check({ symbols: '***AZ', birth: '29-02-2004', issued });
    assert.equal(rows.find(row => row.label === 'Stars and age at registration').kind, kind);
  }
});

test('without an issue date the age comparison uses only conclusive bounds', () => {
  for (const [birth, symbols, first, kind] of [
    ['29-11-2008', '***', '', 'issue'], ['29-11-2015', '*', '', 'issue'],
    ['01-01-1990', '*', '', 'more'], ['01-01-1900', '*', '', 'issue'], ['01-01-1990', '*', '05-2009', 'issue'],
    ['30-05-1990', '*', '05-2008', 'more'],
    ['01-01-1990', '***', '05-2009', 'ok'], ['01-01-2012', '*', '05-2024', 'ok'],
  ]) {
    const rows = check({ birth, symbols: symbols + 'AZ', first });
    assert.equal(rows.find(row => row.label === 'Stars and age at registration').kind, kind, birth + ' ' + symbols);
  }
  for (const values of [
    { symbols: '**', issued: '12-03-2020' }, { symbols: '***', issued: '30-02-2025' },
    { symbols: '***', first: '13-2020' }, { symbols: '***', issued: '12-03-1990' },
  ]) {
    const rows = check({ birth: '01-01-2000', ...values });
    assert.ok(rows.some(row => row.kind === 'issue'));
    assert.ok(rows.filter(row => row.label === 'Stars and age at registration').every(row => row.kind === 'more'));
    assert.equal(symbolPassed(rows), false);
  }
});

test('printed registration dates resolve only when the calendar and month/day ordering allow one century', () => {
  for (const [birth, first, issued, field, kind, detail] of [
    ['01-01-1900', '', '15-05-20', 'issued', 'ok', /2020/],
    ['', '', '15-05-20', 'issued', 'more', /four-digit/],
    ['', '05-1999', '25-11-18', 'issued', 'ok', /25-11-2018/],
    ['01-01-1900', '01-2001', '15-05-20', 'issued', 'ok', /15-05-2020/],
    ['14-06-2001', '06-01', '14-06-01', 'first', 'ok', /06-2001/],
    ['14-06-2001', '', '13-06-01', 'issued', 'issue', /No matching year/],
    ['01-01-1850', '', '29-02-00', 'issued', 'ok', /29-02-2000/],
    ['01-01-2005', '', '28-11-26', 'issued', 'ok', /2026/],
    ['01-01-2005', '', '29-11-26', 'issued', 'issue', /No matching year/],
  ]) {
    const row = check({ birth, first, issued }).find(row => row.field === field);
    assert.equal(row.kind, kind);
    assert.match(row.detail, detail);
  }
});

test('registration cannot predate the scheme, including a two-digit year with no possible century', () => {
  for (const [field, value] of [['first', '12-1948'], ['issued', '31-12-1948'], ['issued', '30-12-48']]) {
    assert.equal(check({ birth: '01-01-1920', [field]: value }).find(row => row.field === field).kind, 'issue');
  }
  assert.equal(check({ first: '01-1949' })[0].kind, 'ok');
  assert.equal(check({ issued: '01-01-1949' })[0].kind, 'ok');
  assert.equal(check({ birth: '01-01-1920', first: '01-49' }).find(row => row.field === 'first').kind, 'ok');
  const centuries = checkCardDetails({ birth: '01-01-1900', issued: '15-05-50' }, core, { ...options, referenceDate: '2051-11-28' });
  assert.equal(centuries.find(row => row.field === 'issued').kind, 'more');
});

test('year-only and month/year births use the full range of possible birthdays', () => {
  for (const [birth, issued, kind] of [
    ['2005', '14-06-2023', 'more'], ['06-2005', '14-06-23', 'more'],
    ['２００５', '31-12-23', 'ok'], ['05/2005', '01-06-23', 'ok'],
    ['07-2005', '30-06-23', 'issue'], ['2006', '31-12-2023', 'issue'],
  ]) {
    const rows = check({ birth, issued, symbols: '***AZ' });
    const birthFormat = rows.find(row => row.label === 'Date of birth');
    assert.equal(birthFormat.kind, 'ok');
    assert.match(birthFormat.detail, /format/);
    const stars = rows.find(row => row.label === 'Stars and age at registration');
    assert.equal(stars.kind, kind, birth + ' ' + issued);
    if (kind === 'more') {
      assert.equal(stars.field, 'birth');
      assert.match(stars.detail, /full birth date/);
    }
  }
  for (const birth of ['13-2000', '0000', '2027', '12-2026']) assert.equal(check({ birth })[0].kind, 'issue');
  assert.equal(check({ birth: '05-2000', issued: '30-04-2000' }).find(row => row.field === 'issued').kind, 'issue');
});

test('a partial birth date cannot extend past the last day of the first registration month', () => {
  for (const [first, issued, stars, kind] of [
    ['01-2005', '01-02-2023', '*', 'issue'],
    ['01-05', '01-02-2023', '***', 'ok'],
    ['01-2005', '30-01-2023', '***', 'more'],
  ]) {
    const rows = check({ birth: '2005', first, issued, symbols: stars + 'AZ' });
    const age = rows.find(row => row.label === 'Stars and age at registration');
    assert.equal(age.kind, kind, `${first} / ${issued} / ${stars}`);
    assert.equal(symbolPassed(rows), kind === 'ok');
  }
});

test('compares registration months at month precision and full dates at day precision', () => {
  const ordered = check({ birth: '08-06-2001', first: '06-2001', issued: '30-06-2001' });
  assert.ok(ordered.every(row => row.kind === 'ok'));
  const reversed = check({ birth: '08-06-2001', issued: '07-06-2001' });
  assert.match(reversed.find(row => row.field === 'issued').detail, /before the date of birth/);
  const first = check({ birth: '01-06-2001', first: '05-2001' });
  assert.match(first.find(row => row.field === 'first').detail, /before the birth month/);
  const issue = check({ first: '06-2021', issued: '01-06-2020' });
  assert.match(issue.find(row => row.field === 'issued').detail, /before the first registration month/);
});
