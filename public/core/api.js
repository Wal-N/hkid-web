let initialization;
let bindings;
let attempt = 0;

async function initialize() {
  const glue = new URL('./hkid_web_core.js', import.meta.url);
  const binary = new URL('./hkid_web_core_bg.wasm', import.meta.url);
  const version = new URL(import.meta.url).searchParams.get('v');
  if (version) {
    glue.searchParams.set('v', version);
    binary.searchParams.set('v', version);
  }
  if (attempt > 0) {
    // Browsers can cache failed module loads for the lifetime of the page.
    glue.searchParams.set('retry', String(attempt));
    binary.searchParams.set('retry', String(attempt));
  }
  attempt++;
  const module = await import(glue.href);
  await module.default({ module_or_path: binary });
  bindings = module;
}

export function loadCore() {
  if (!initialization) {
    initialization = initialize().catch(error => {
      initialization = undefined;
      throw error;
    });
  }
  return initialization;
}

export function generateCard(date) {
  return JSON.parse(bindings.generate_card(date));
}

export function validateNumber(input) {
  if (typeof input !== 'string') return { status: 'invalid' };
  const result = JSON.parse(bindings.validate_number(input));
  if (result.status === 'incorrect') {
    const {body} = recognizedNumberParts(input);
    result.digit = JSON.parse(bindings.validate_number(body)).digit;
  }
  return result;
}

// Split a complete number only after the core has recognized its format.
export function recognizedNumberParts(raw) {
  const characters = raw.normalize('NFKC').replace(/[\s()]/g, '').toUpperCase();
  return {body: characters.slice(0, -1), digit: characters.slice(-1)};
}

export function checkNumberParts(body, digit) {
  return typeof body === 'string' && typeof digit === 'string' && bindings.check_number_parts(body, digit);
}

export function completeNumber(input) {
  if (typeof input !== 'string') return null;
  return bindings.complete_number(input) ?? null;
}

export function checkNameParts(chineseSurname, chineseGiven, englishSurname, englishGiven) {
  return JSON.parse(bindings.check_name_parts(
    chineseSurname ?? '', chineseGiven ?? '', englishSurname ?? '', englishGiven ?? '',
  ));
}

export function parseSymbols(input) {
  if (typeof input !== 'string') return { status: 'unknown' };
  return JSON.parse(bindings.parse_symbols(input));
}

export function symbolCatalog() {
  return JSON.parse(bindings.symbol_catalog());
}

export function checkPrintedFields(chinese, canonicalNumber, normalizedSymbols, english = '', printedCodes = '') {
  return JSON.parse(bindings.check_printed_fields(chinese, canonicalNumber, normalizedSymbols, english, printedCodes));
}

export function checkPrefixDates(canonicalNumber, normalizedSymbols, birthIso, firstYearMonth) {
  return JSON.parse(bindings.check_prefix_dates(canonicalNumber, normalizedSymbols, birthIso, firstYearMonth));
}
