import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { before, mock, test } from 'node:test';
import { loadCore, generateCard, validateNumber, completeNumber, parseSymbols, checkPrintedFields, checkPrefixDates } from '../public/core/api.js';

// Unmodified conformance/hkid-number.json from the hkid-utils 1.4.0 release.
const vectors = JSON.parse(await readFile(new URL('./fixtures/hkid-number.json', import.meta.url), 'utf8'));

before(async () => {
  const wasm = new URL('../public/core/hkid_web_core_bg.wasm', import.meta.url);
  const fetchFile = mock.method(globalThis, 'fetch', async url => {
    assert.equal(String(url), wasm.href);
    return new Response(await readFile(wasm), { headers: { 'Content-Type': 'application/wasm' } });
  });
  try {
    await loadCore();
  } finally {
    fetchFile.mock.restore();
  }
});

test('bundled WASM returns strict validation results for all upstream number cases', () => {
  for (const { id, input, expect } of vectors.parseCases) {
    // Upstream's permissive parse cases also include inputs missing their check digit.
    const expected = id.endsWith('without-check-digit')
      ? { status: 'missing', digit: expect.checkDigit }
      : { status: 'valid', number: expect.complete };
    assert.deepEqual(validateNumber(input), expected, id);
  }
  const errors = { INVALID_FORMAT: { status: 'invalid' }, INVALID_CHECK_DIGIT: { status: 'incorrect', digit: '3' } };
  for (const { id, input, expectError } of vectors.invalidParseCases) {
    assert.deepEqual(validateNumber(input), errors[expectError], id);
  }
  assert.deepEqual(validateNumber('Ａ０００００２（０）'), { status: 'incorrect', digit: 'A' });
});

test('first-registration advisories follow the upstream first-issue month boundaries', () => {
  const prefixes = new Set(vectors.firstIssuePrefixCases.flatMap(vector => vector.expectPrefixes));
  // Upstream exempts L from this advisory because its recorded issue period is incomplete.
  prefixes.delete('L');
  for (const prefix of prefixes) {
    const number = completeNumber(prefix + '123456');
    for (const { id, month, expectPrefixes } of vectors.firstIssuePrefixCases) {
      const { firstMismatch } = checkPrefixDates(number, '', '', month);
      assert.equal(firstMismatch, !expectPrefixes.includes(prefix), id + ': ' + prefix);
    }
  }
});

test('symbol diagnostics identify the character or canonical codes rejected by the parser', () => {
  assert.deepEqual(parseSymbols('AZ?'), { status: 'unknown', codes: ['?'] });
  assert.deepEqual(parseSymbols('A\nZ'), { status: 'unknown', codes: ['\n'] });
  assert.deepEqual(parseSymbols('zz'), { status: 'duplicate', codes: ['Z'] });
  assert.deepEqual(parseSymbols('azx'), { status: 'conflict', codes: ['Z', 'X'] });
});

test('printed Chinese name length counts characters across the surname and given name', () => {
  const six = '陳\u{E0100} 𠮷\uFE00一二三四';
  assert.equal(checkPrintedFields(six, '', '').nameTooLong, false);
  assert.equal(checkPrintedFields(six + '五', '', '').nameTooLong, true);
  assert.equal(checkPrintedFields('陳一二三四五六', '', '').nameTooLong, true);
});

test('printed English name length includes the comma and spaces', () => {
  const forty = 'WONG, ' + 'A'.repeat(34);
  assert.equal(checkPrintedFields('', '', '', forty).englishTooLong, false);
  assert.equal(checkPrintedFields('', '', '', forty + 'B').englishTooLong, true);
});

test('printed codes check four-digit base groups, character count and reference coverage', () => {
  const result = (name, codes) => checkPrintedFields(name, '', '', '', codes);
  assert.equal(result('', '0001 0022').codeStatus, 'format');
  assert.equal(result('陳', '711').codeStatus, 'invalid');
  assert.equal(result('', '0000 '.repeat(7)).codeStatus, 'tooMany');
  assert.equal(result('陳大文', '7115 1129').codeStatus, 'count');
  assert.equal(result('陳\u{E0100} 大文', '7115 1129 2429').codeStatus, 'match');
  const swapped = result('陳大文', '7115 2429 1129');
  assert.equal(swapped.codeStatus, 'mismatch');
  assert.equal(swapped.codePosition, 2);
  assert.equal(result('陳𠮷', '7115 0001').codeStatus, 'unknown');
  assert.equal(result('𠮷陳', '0001 0001').codeStatus, 'mismatch');
});

test('birthplace advisories use the complete number, prefix history and birth detail amendments', () => {
  const numberFor = prefix => {
    const body = prefix + '123456';
    return body + '(' + validateNumber(body).digit + ')';
  };
  for (const prefix of ['Y', 'Z', 'S', 'N']) {
    const number = numberFor(prefix);
    for (const marks of ['***AX', 'W', 'O']) {
      assert.equal(checkPrintedFields('', number, marks).birthplaceMismatch, true, prefix + ' ' + marks);
    }
    for (const marks of ['', '***AZ', '***AXB', '***A', 'Q', 'XX']) {
      assert.equal(checkPrintedFields('', number, marks).birthplaceMismatch, false, prefix + ' ' + marks);
    }
  }
  for (const number of ['', 'Y123456', 'Y123456(?)', numberFor('A'), numberFor('YN')]) {
    assert.equal(checkPrintedFields('', number, '***AX').birthplaceMismatch, false, number);
  }
});

test('generated samples contain printable card fields and a summary in both languages', () => {
  for (let i = 0; i < 50; i++) {
    const card = generateCard('2026-11-25');
    assert.deepEqual(validateNumber(card.number), { status: 'valid', number: card.number });
    assert.match(card.chineseName, /\p{Script=Han}/u);
    assert.match(card.englishName, /.+, .+/);
    assert.match(card.commercialCodes, /^\d{4}( \d{4})*$/);
    assert.match(card.sex, /^(男 M|女 F)$/);
    assert.match(card.birthDate, /^\d{2}-\d{2}-\d{4}$/);
    assert.match(card.firstRegistration, /^\d{2}-\d{2}$/);
    assert.match(card.registrationDate, /^\d{2}-\d{2}-\d{2}$/);
    assert.ok(card.symbols.length > 0);
    assert.match(card.summaries.en, /holder/i);
    assert.match(card.summaries['zh-HK'], /持有人/);
    const female = card.sex === '女 F';
    assert.match(card.summaries.en, female ? /\bShe has the right of abode/ : /\bHe has the right of abode/);
    assert.match(card.summaries['zh-HK'], female ? /她享有香港居留權/ : /他享有香港居留權/);
  }
});
