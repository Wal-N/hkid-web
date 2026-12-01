use chrono::NaiveDate;
use hkid_utils::{
    ChineseCommercialCode, ChineseName, ChineseNameEntry, EnglishName, HkidCard, HkidCardFields,
    HkidGenerator, HkidNumber, HkidSuspicion, HkidSymbol, HkidSymbolCategory, HkidSymbols,
    ParseNumberWithCheckDigitError, ParseSymbolsError,
};
use serde_json::json;
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub fn generate_card(date: &str) -> Result<String, JsError> {
    let reference: NaiveDate = date.parse()?;
    let card = HkidGenerator::new().card_on(reference, None)?;
    let fields = card.fields();
    let codes: Vec<String> = fields
        .chinese_name
        .commercial_codes()
        .iter()
        .map(ToString::to_string)
        .collect();
    let number = fields
        .hkid_number
        .as_ref()
        .ok_or_else(|| JsError::new("Missing generated number"))?;
    let sex = fields
        .sex
        .ok_or_else(|| JsError::new("Missing generated sex"))?;
    Ok(json!({
        "number": number.to_string(),
        "chineseName": fields.chinese_name.to_string(),
        "englishName": fields.english_name.to_string(),
        "commercialCodes": codes.join(" "),
        "sex": sex.to_string(),
        "birthDate": card.printed_date_of_birth(),
        "firstRegistration": card.printed_first_registration_year_month(),
        "registrationDate": card.printed_date_of_registration(),
        "symbols": fields.symbols.to_string(),
        "summaries": {
            "zh-HK": card.describe_holder_on(Some("zh-HK"), reference)?,
            "en": card.describe_holder_on(Some("en"), reference)?,
        },
    })
    .to_string())
}

#[wasm_bindgen]
pub fn validate_number(input: &str) -> String {
    use ParseNumberWithCheckDigitError::*;
    match HkidNumber::parse_with_check_digit(input) {
        Ok(number) => json!({ "status": "valid", "number": number.to_string() }),
        Err(MissingCheckDigit) => match input.parse::<HkidNumber>() {
            Ok(number) => json!({ "status": "missing", "digit": number.check_digit().to_string() }),
            Err(_) => json!({ "status": "invalid" }),
        },
        Err(InvalidCheckDigit) => json!({ "status": "incorrect" }),
        Err(InvalidFormat) => json!({ "status": "invalid" }),
    }
    .to_string()
}

#[wasm_bindgen]
pub fn check_number_parts(body: &str, digit: &str) -> bool {
    HkidNumber::is_valid_check_digit(body, digit)
}

#[wasm_bindgen]
pub fn complete_number(input: &str) -> Option<String> {
    input
        .parse::<HkidNumber>()
        .ok()
        .map(|number| number.to_string())
}

#[wasm_bindgen]
pub fn check_name_parts(
    chinese_surname: &str,
    chinese_given: &str,
    english_surname: &str,
    english_given: &str,
) -> String {
    json!({
        "chinese": ChineseName::is_valid(Some(chinese_surname), Some(chinese_given)),
        "english": EnglishName::is_valid(Some(english_surname), Some(english_given)),
        "chineseSurnameValid": chinese_surname.is_empty() || ChineseName::is_valid_part(chinese_surname),
        "chineseGivenValid": chinese_given.is_empty() || ChineseName::is_valid_part(chinese_given),
        "englishSurnameValid": english_surname.is_empty() || EnglishName::is_valid_part(english_surname),
        "englishGivenValid": english_given.is_empty() || EnglishName::is_valid_part(english_given),
    })
    .to_string()
}

fn symbol_entries(symbols: &[HkidSymbol]) -> Vec<serde_json::Value> {
    symbols
        .iter()
        .map(|symbol| {
            let category = match symbol.category() {
                HkidSymbolCategory::ReEntryPermitEligibility => "reEntryPermit",
                HkidSymbolCategory::ResidentialStatus => "residence",
                HkidSymbolCategory::ReportedPlaceOfBirth => "birthplace",
                HkidSymbolCategory::OtherInformation => "other",
            };
            json!({
                "code": symbol.code(),
                "category": category,
                "en": symbol.description(),
                "zh-HK": symbol.traditional_chinese_description(),
            })
        })
        .collect()
}

#[wasm_bindgen]
pub fn symbol_catalog() -> String {
    json!(symbol_entries(HkidSymbol::all())).to_string()
}

#[wasm_bindgen]
pub fn parse_symbols(input: &str) -> String {
    match input.parse::<HkidSymbols>() {
        Ok(symbols) => json!({
            "status": "valid",
            "canonical": symbols.to_string(),
            "entries": symbol_entries(symbols.as_slice()),
        }),
        Err(ParseSymbolsError::UnknownCode(ch)) => json!({ "status": "unknown", "codes": [ch] }),
        Err(ParseSymbolsError::Duplicate(symbol)) => {
            json!({ "status": "duplicate", "codes": [symbol.code()] })
        }
        Err(ParseSymbolsError::Conflicting(first, second)) => {
            json!({ "status": "conflict", "codes": [first.code(), second.code()] })
        }
    }
    .to_string()
}

#[wasm_bindgen]
pub fn check_printed_fields(
    chinese: &str,
    canonical_number: &str,
    normalized_symbols: &str,
    english: &str,
    printed_codes: &str,
) -> String {
    // Spacing and Han variation selectors do not add another printed name character.
    let characters: Vec<char> = chinese
        .chars()
        .filter(|c| {
            !c.is_whitespace() && !matches!(c, '\u{fe00}'..='\u{fe0f}' | '\u{e0100}'..='\u{e01ef}')
        })
        .take(ChineseName::MAX_LENGTH + 1)
        .collect();
    let (code_status, code_position) = check_name_codes(&characters, printed_codes);
    json!({
        "nameTooLong": characters.len() > ChineseName::MAX_LENGTH,
        "englishTooLong": english.chars().nth(EnglishName::MAX_LENGTH).is_some(),
        "codeStatus": code_status,
        "codePosition": code_position,
        "birthplaceMismatch": prefix_suspicions(canonical_number, normalized_symbols, "", "")
            .contains(&HkidSuspicion::PrefixBirthPlaceMismatch),
    })
    .to_string()
}

fn check_name_codes(characters: &[char], printed_codes: &str) -> (&'static str, Option<usize>) {
    let groups: Vec<&str> = printed_codes
        .split_whitespace()
        .take(ChineseName::MAX_LENGTH + 1)
        .collect();
    if groups.len() > ChineseName::MAX_LENGTH {
        return ("tooMany", None);
    }
    if groups
        .iter()
        .any(|group| ChineseCommercialCode::new(group, None).is_err())
    {
        return ("invalid", None);
    }
    if groups.is_empty() || characters.is_empty() || characters.len() > ChineseName::MAX_LENGTH {
        return ("format", None);
    }
    if characters.len() != groups.len() {
        return ("count", None);
    }
    // The bundled name seed is a partial reference. It cannot rule out alternative codes or glyphs.
    let Ok(reference) = ChineseNameEntry::all() else {
        return ("unknown", None);
    };
    let mut unknown = false;
    for (index, (&character, code)) in characters.iter().zip(groups).enumerate() {
        let mut candidates = reference
            .iter()
            .filter(|entry| entry.character() == character)
            .peekable();
        if candidates.peek().is_none() {
            unknown = true;
        } else if !candidates.any(|entry| entry.commercial_code().code() == code) {
            return ("mismatch", Some(index + 1));
        }
    }
    if unknown {
        ("unknown", None)
    } else {
        ("match", None)
    }
}

#[wasm_bindgen]
pub fn check_prefix_dates(
    canonical_number: &str,
    normalized_symbols: &str,
    birth_iso: &str,
    first_year_month: &str,
) -> String {
    let suspicions = prefix_suspicions(
        canonical_number,
        normalized_symbols,
        birth_iso,
        first_year_month,
    );
    json!({
        "birthMismatch": suspicions.contains(&HkidSuspicion::PrefixBirthDateMismatch),
        "firstMismatch": suspicions.contains(&HkidSuspicion::PrefixFirstRegistrationMismatch),
    })
    .to_string()
}

fn prefix_suspicions(
    canonical_number: &str,
    normalized_symbols: &str,
    birth_iso: &str,
    first_year_month: &str,
) -> Vec<HkidSuspicion> {
    let Ok(number) = HkidNumber::parse_with_check_digit(canonical_number) else {
        return Vec::new();
    };
    let Some(prefix) = number.defined_prefix() else {
        return Vec::new();
    };
    let mut fields = HkidCardFields {
        hkid_number: Some(number),
        ..Default::default()
    };
    // A series dates either birth registrations or first issues. Unrelated entries
    // (including the registration date of a replacement card) cannot date the number.
    if prefix.birth_registration_period().is_some() {
        let Ok(symbols) = normalized_symbols.parse::<HkidSymbols>() else {
            return Vec::new();
        };
        fields.symbols = symbols;
        fields.date_of_birth = birth_iso.parse().ok();
    } else {
        fields.first_registration_year_month = first_year_month.parse().ok();
    }
    HkidCard::new(fields)
        .map(|card| card.find_suspicions())
        .unwrap_or_default()
}
