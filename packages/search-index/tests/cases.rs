//! The searches every engine of Binder and Cursive must answer the same way,
//! shared with the memory engine and the server: `cases.json` in
//! `@scholarkit/search`.

use std::collections::HashMap;

use search_index::{Entry, Filters, SearchIndex, SearchQuery};
use serde_json::Value;

const CASES: &str = include_str!("../../search/src/cases.json");

/// Entries grouped per item, as `groupResults` groups them: the best place
/// counts, and more places lift an item a little.
fn groups(
    index: &SearchIndex,
    query: &SearchQuery,
    scope: Option<&str>,
    scopes: &HashMap<String, String>,
    items: &HashMap<String, String>,
) -> Vec<(String, String)> {
    let hits = index.search(query).unwrap();
    let mut by_item: Vec<(String, Vec<(String, f32)>)> = Vec::new();
    for hit in hits {
        if scope.is_some_and(|scope| scopes[&hit.id] != scope) {
            continue;
        }
        let item = items[&hit.id].clone();
        match by_item.iter_mut().find(|(i, _)| *i == item) {
            Some((_, list)) => list.push((hit.id, hit.score)),
            None => by_item.push((item, vec![(hit.id, hit.score)])),
        }
    }
    let mut scored: Vec<(String, String, f32)> = by_item
        .into_iter()
        .map(|(item, list)| {
            let best =
                list.iter().cloned().fold(
                    (String::new(), f32::MIN),
                    |a, b| if b.1 > a.1 { b } else { a },
                );
            let score = best.1 * (1.0 + (list.len() as f32).log10() / 4.0);
            (item, best.0, score)
        })
        .collect();
    scored.sort_by(|a, b| b.2.total_cmp(&a.2));
    scored
        .into_iter()
        .map(|(item, best, _)| (item, best))
        .collect()
}

#[test]
fn the_shared_search_cases() {
    let cases: Value = serde_json::from_str(CASES).unwrap();
    let raw = cases["entries"].as_array().unwrap();
    let entries: Vec<Entry> = raw
        .iter()
        .map(|entry| serde_json::from_value(entry.clone()).unwrap())
        .collect();
    let scopes: HashMap<String, String> = raw
        .iter()
        .map(|e| {
            (
                e["id"].as_str().unwrap().into(),
                e["scope"].as_str().unwrap().into(),
            )
        })
        .collect();
    let items: HashMap<String, String> = raw
        .iter()
        .map(|e| {
            (
                e["id"].as_str().unwrap().into(),
                e["item"].as_str().unwrap().into(),
            )
        })
        .collect();
    let places: HashMap<String, String> = raw
        .iter()
        .map(|e| {
            (
                e["id"].as_str().unwrap().into(),
                e["place"]["kind"].as_str().unwrap().into(),
            )
        })
        .collect();

    let index = SearchIndex::in_memory().unwrap();
    index.update(&entries, &[]).unwrap();

    let mut failures = Vec::new();
    for case in cases["cases"].as_array().unwrap() {
        if let Some(engines) = case["engines"].as_array() {
            if !engines.iter().any(|e| e == "desktop") {
                continue;
            }
        }
        let about = case["about"].as_str().unwrap();
        let filters: Option<Filters> = case
            .get("filters")
            .map(|f| serde_json::from_value(f.clone()).unwrap());
        let query = SearchQuery {
            text: case["query"].as_str().unwrap().into(),
            filters,
        };
        let found = groups(&index, &query, case["scope"].as_str(), &scopes, &items);
        let found_items: Vec<&str> = found.iter().map(|(item, _)| item.as_str()).collect();
        let strings = |key: &str| -> Vec<String> {
            case[key]
                .as_array()
                .map(|list| {
                    list.iter()
                        .map(|v| v.as_str().unwrap().to_string())
                        .collect()
                })
                .unwrap_or_default()
        };
        let mut check = |ok: bool, what: String| {
            if !ok {
                failures.push(format!("{about}: {what}, found {found_items:?}"));
            }
        };
        if let Some(first) = case["first"].as_str() {
            check(
                found_items.first() == Some(&first),
                format!("{first} first"),
            );
        }
        for item in strings("includes") {
            check(
                found_items.contains(&item.as_str()),
                format!("includes {item}"),
            );
        }
        for item in strings("excludes") {
            check(
                !found_items.contains(&item.as_str()),
                format!("leaves out {item}"),
            );
        }
        if case.get("groups").is_some() {
            let expected = strings("groups");
            check(found_items == expected, format!("exactly {expected:?}"));
        }
        if let Some(place) = case["firstPlace"].as_str() {
            let first = found.first().map(|(_, best)| places[best].as_str());
            check(first == Some(place), format!("first place {place}"));
        }
    }
    assert!(failures.is_empty(), "{}", failures.join("\n"));
}

#[test]
fn updates_and_removes_entries() {
    let index = SearchIndex::in_memory().unwrap();
    let entry = |id: &str, text: &str, hash: &str| Entry {
        id: id.into(),
        item: id.into(),
        title: "A note".into(),
        byline: String::new(),
        text: text.into(),
        kind: None,
        status: None,
        tags: vec![],
        year: None,
        hash: hash.into(),
    };
    index
        .update(
            &[
                entry("a", "zebras on campus", "1"),
                entry("b", "lions", "1"),
            ],
            &[],
        )
        .unwrap();
    let search = |text: &str| {
        index
            .search(&SearchQuery {
                text: text.into(),
                filters: None,
            })
            .unwrap()
            .into_iter()
            .map(|hit| hit.id)
            .collect::<Vec<_>>()
    };
    assert_eq!(search("zebra "), ["a"]);
    index
        .update(&[entry("a", "giraffes", "2")], &["b".into()])
        .unwrap();
    assert!(search("zebra ").is_empty());
    assert!(search("lions ").is_empty());
    assert_eq!(search("giraffe "), ["a"]);
    assert_eq!(
        index.hashes().unwrap(),
        HashMap::from([("a".to_string(), "2".to_string())])
    );
}

#[test]
fn keeps_the_index_on_disk() {
    let folder = std::env::temp_dir().join(format!("search-index-test-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&folder);
    {
        let index = SearchIndex::open(&folder).unwrap();
        let entry: Entry = serde_json::from_value(serde_json::json!({"id": "x", "item": "x", "title": "Kept", "text": "on disk", "hash": "h"})).unwrap();
        index.update(&[entry], &[]).unwrap();
    }
    let index = SearchIndex::open(&folder).unwrap();
    assert_eq!(
        index.hashes().unwrap().get("x").map(String::as_str),
        Some("h")
    );
    // An index of another version is made again.
    std::fs::write(folder.join("version"), "0").unwrap();
    drop(index);
    let index = SearchIndex::open(&folder).unwrap();
    assert!(index.hashes().unwrap().is_empty());
    std::fs::remove_dir_all(&folder).unwrap();
}
