//! Words as search compares them, the same way as `engine.ts` in
//! `@scholarkit/search`: lower case, without accents, apostrophes inside a
//! word dropped.

use rust_stemmers::{Algorithm, Stemmer};
use unicode_normalization::char::is_combining_mark;
use unicode_normalization::UnicodeNormalization;

/// A word as search compares it: lower case, without accents.
pub fn fold(text: &str) -> String {
    text.nfd()
        .filter(|c| !is_combining_mark(*c))
        .flat_map(char::to_lowercase)
        .collect()
}

fn is_word_char(c: char) -> bool {
    c.is_alphanumeric()
}

fn is_apostrophe(c: char) -> bool {
    c == '\'' || c == '’'
}

/// The words of a text, folded: runs of letters and digits, with an
/// apostrophe inside a word (“don't”) kept out.
pub fn words(text: &str) -> Vec<String> {
    let chars: Vec<char> = text.chars().collect();
    let mut found = Vec::new();
    let mut at = 0;
    while at < chars.len() {
        if !is_word_char(chars[at]) {
            at += 1;
            continue;
        }
        let mut word = String::new();
        while at < chars.len() {
            if is_word_char(chars[at]) {
                word.push(chars[at]);
                at += 1;
            } else if is_apostrophe(chars[at])
                && chars.get(at + 1).is_some_and(|c| c.is_alphabetic())
            {
                at += 1;
            } else {
                break;
            }
        }
        found.push(fold(&word));
    }
    found
}

/// How many letters a word may have wrong and still match.
pub fn typos_allowed(word: &str) -> u8 {
    match word.chars().count() {
        n if n >= 9 => 2,
        n if n >= 5 => 1,
        _ => 0,
    }
}

/// The languages the index knows the word forms of.
pub const LANGUAGES: [Algorithm; 17] = [
    Algorithm::English,
    Algorithm::German,
    Algorithm::Dutch,
    Algorithm::French,
    Algorithm::Spanish,
    Algorithm::Italian,
    Algorithm::Portuguese,
    Algorithm::Swedish,
    Algorithm::Danish,
    Algorithm::Norwegian,
    Algorithm::Finnish,
    Algorithm::Hungarian,
    Algorithm::Romanian,
    Algorithm::Russian,
    Algorithm::Turkish,
    Algorithm::Greek,
    Algorithm::Arabic,
];

/// The languages of a text, for its word forms: the one it seems to be in,
/// and English too when that is unsure, as it is for short texts.
pub fn languages_of(text: &str) -> Vec<Algorithm> {
    let Some(info) = whatlang::detect(text) else {
        return vec![Algorithm::English];
    };
    let language = algorithm_of(info.lang());
    if info.is_reliable() || language == Algorithm::English {
        vec![language]
    } else {
        vec![language, Algorithm::English]
    }
}

fn algorithm_of(lang: whatlang::Lang) -> Algorithm {
    use whatlang::Lang;
    match lang {
        Lang::Deu => Algorithm::German,
        Lang::Nld => Algorithm::Dutch,
        Lang::Fra => Algorithm::French,
        Lang::Spa => Algorithm::Spanish,
        Lang::Ita => Algorithm::Italian,
        Lang::Por => Algorithm::Portuguese,
        Lang::Swe => Algorithm::Swedish,
        Lang::Dan => Algorithm::Danish,
        Lang::Nob => Algorithm::Norwegian,
        Lang::Fin => Algorithm::Finnish,
        Lang::Hun => Algorithm::Hungarian,
        Lang::Ron => Algorithm::Romanian,
        Lang::Rus => Algorithm::Russian,
        Lang::Tur => Algorithm::Turkish,
        Lang::Ell => Algorithm::Greek,
        Lang::Ara => Algorithm::Arabic,
        _ => Algorithm::English,
    }
}

/// Each word's stem in each of `languages`, without repeats for a word.
/// Numbers stay as they are.
pub fn stems(words: &[String], languages: &[Algorithm]) -> Vec<String> {
    let stemmers: Vec<Stemmer> = languages.iter().map(|l| Stemmer::create(*l)).collect();
    let mut found = Vec::with_capacity(words.len());
    for word in words {
        if word.chars().any(|c| c.is_numeric()) {
            found.push(word.clone());
            continue;
        }
        let start = found.len();
        for stemmer in &stemmers {
            let stem = stemmer.stem(word).into_owned();
            if !found[start..].contains(&stem) {
                found.push(stem);
            }
        }
    }
    found
}

/// A query word's stems in every language, without repeats: the query
/// doesn't say its language, the entries do.
pub fn stems_everywhere(word: &str) -> Vec<String> {
    let mut found: Vec<String> = Vec::new();
    if word.chars().any(|c| c.is_numeric()) {
        return vec![word.to_string()];
    }
    for language in LANGUAGES {
        let stem = Stemmer::create(language).stem(word).into_owned();
        if !stem.is_empty() && !found.contains(&stem) {
            found.push(stem);
        }
    }
    found
}

/// A query: the words that must match, phrases in quotes and -words.
#[derive(Debug, Default, PartialEq)]
pub struct ParsedQuery {
    /// Words that must match, folded, without repeats.
    pub words: Vec<String>,
    /// Whether the last word is still being typed: it also matches the start of a word.
    pub typing: bool,
    /// Phrases that must stand together, each as its words.
    pub phrases: Vec<Vec<String>>,
    /// Words whose entries are left out.
    pub without: Vec<String>,
}

fn is_quote(c: char) -> bool {
    matches!(c, '"' | '“' | '”' | '„')
}

/// A query's words, phrases in quotes and -words, as `parseQuery` reads them.
pub fn parse_query(text: &str) -> ParsedQuery {
    let mut parsed = ParsedQuery::default();
    let mut words: Vec<String> = Vec::new();

    // Phrases in quotes; an open quote runs to the end.
    let mut rest = String::new();
    let mut chars = text.chars().peekable();
    while let Some(c) = chars.next() {
        if is_quote(c) {
            let mut inner = String::new();
            for next in chars.by_ref() {
                if is_quote(next) {
                    break;
                }
                inner.push(next);
            }
            let phrase = self::words(&inner);
            if !phrase.is_empty() {
                words.extend(phrase.iter().cloned());
                parsed.phrases.push(phrase);
            }
            rest.push(' ');
        } else {
            rest.push(c);
        }
    }

    // -words, at the start or after a space.
    let mut plain = Vec::new();
    for part in rest.split_whitespace() {
        match part.strip_prefix('-') {
            Some(word) if word.starts_with(is_word_char) => {
                parsed.without.extend(self::words(word));
            }
            _ => plain.extend(self::words(part)),
        }
    }
    words.extend(plain.iter().cloned());

    // A word right at the end, without a space or a closing quote after it, is being typed.
    let trimmed = text.trim_end();
    parsed.typing = !plain.is_empty()
        && text.chars().last().is_some_and(is_word_char)
        && !trimmed.chars().last().is_some_and(is_quote);
    if parsed.typing {
        let last = plain.last().cloned().unwrap_or_default();
        if let Some(at) = words.iter().rposition(|w| *w == last) {
            words.remove(at);
        }
        words.push(last);
    }
    // Without repeats, keeping the typed word last.
    let mut seen = Vec::new();
    for (at, word) in words.iter().enumerate() {
        let is_last = at + 1 == words.len();
        if seen.contains(word) {
            if is_last && parsed.typing {
                seen.retain(|w| w != word);
                seen.push(word.clone());
            }
            continue;
        }
        seen.push(word.clone());
    }
    parsed.words = seen;
    parsed
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn folds_accents_and_case() {
        assert_eq!(fold("Gründlich"), "grundlich");
        assert_eq!(
            words("Don't read “Écrits”, 2021!"),
            ["dont", "read", "ecrits", "2021"]
        );
    }

    #[test]
    fn parses_phrases_words_and_typing() {
        let parsed = parse_query("\"read on paper\" students -phone recal");
        assert_eq!(parsed.words, ["read", "on", "paper", "students", "recal"]);
        assert_eq!(parsed.phrases, [vec!["read", "on", "paper"]]);
        assert_eq!(parsed.without, ["phone"]);
        assert!(parsed.typing);
        assert!(!parse_query("recal ").typing);
        assert!(!parse_query("\"read on paper\"").typing);
    }

    #[test]
    fn stems_in_every_language() {
        assert!(stems_everywhere("studenten").contains(&"student".to_string()));
        assert_eq!(stems(&["boeken".into()], &[Algorithm::Dutch]), ["boek"]);
        assert_eq!(
            languages_of("Die Studenten lasen am Bildschirm weniger gründlich als auf Papier."),
            [Algorithm::German]
        );
        assert_eq!(
            languages_of("De eerstejaars lazen hun boeken liever op papier."),
            [Algorithm::Dutch, Algorithm::English]
        );
    }
}
