//! Reads the text in a picture with the system's own reader: Apple Vision on macOS, Windows OCR
//! on Windows. Elsewhere, or when the system can't read one of the languages asked for, there is
//! no reader here and the window reads with Tesseract instead.

use serde::Serialize;

/// A word and where it stands, as fractions of the picture's width and height from its top left.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Word {
    pub text: String,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

/// What the reader found: its name and the picture's lines, top to bottom, each a list of words.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Read {
    pub reader: String,
    pub lines: Vec<Vec<Word>>,
}

/// A language as Tesseract names it ("nld"), as the systems name it ("nl-NL").
pub fn system_language(code: &str) -> Option<&'static str> {
    Some(match code {
        "eng" => "en-US",
        "nld" => "nl-NL",
        "deu" => "de-DE",
        "fra" => "fr-FR",
        "spa" => "es-ES",
        "ita" => "it-IT",
        "por" => "pt-BR",
        "swe" => "sv-SE",
        "dan" => "da-DK",
        "pol" => "pl-PL",
        "rus" => "ru-RU",
        _ => return None,
    })
}

/// The systems' tags for languages such as "nld+eng"; none when one has no tag (Latin).
fn system_languages(languages: &str) -> Option<Vec<&'static str>> {
    languages
        .split('+')
        .filter(|code| !code.is_empty())
        .map(system_language)
        .collect()
}

/// Words cut from a line's text, each given its share of the line's width by its characters:
/// for a reader that places only the line.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub fn spread_words(text: &str, x: f64, y: f64, width: f64, height: f64) -> Vec<Word> {
    let total = text.chars().count().max(1) as f64;
    let mut words = Vec::new();
    let mut before = 0usize;
    for part in text.split(char::is_whitespace) {
        let length = part.chars().count();
        if length > 0 {
            words.push(Word {
                text: part.to_string(),
                x: x + width * before as f64 / total,
                y,
                width: width * length as f64 / total,
                height,
            });
        }
        // The part and the one whitespace character after it.
        before += length + 1;
    }
    words
}

/// The text in a picture's bytes (PNG, JPEG, …), in the languages Tesseract names as "nld+eng".
/// None when the system has no reader for them.
pub fn read(bytes: &[u8], languages: &str) -> Result<Option<Read>, String> {
    let Some(tags) = system_languages(languages) else {
        return Ok(None);
    };
    if tags.is_empty() {
        return Ok(None);
    }
    platform::read(bytes, &tags)
}

#[cfg(not(any(target_os = "macos", windows)))]
mod platform {
    pub fn read(_bytes: &[u8], _tags: &[&str]) -> Result<Option<super::Read>, String> {
        Ok(None)
    }
}

#[cfg(target_os = "macos")]
mod platform {
    use super::{spread_words, Read, Word};
    use objc2::rc::Retained;
    use objc2::AnyThread;
    use objc2_foundation::{NSArray, NSData, NSDictionary, NSRange, NSString};
    use objc2_vision::{
        VNImageRequestHandler, VNRecognizeTextRequest, VNRequest, VNRequestTextRecognitionLevel,
    };

    pub fn read(bytes: &[u8], tags: &[&str]) -> Result<Option<Read>, String> {
        objc2::rc::autoreleasepool(|_| {
            let request = VNRecognizeTextRequest::new();
            request.setRecognitionLevel(VNRequestTextRecognitionLevel::Accurate);
            request.setUsesLanguageCorrection(true);
            let supported = unsafe { request.supportedRecognitionLanguagesAndReturnError() }
                .map_err(|error| error.localizedDescription().to_string())?;
            let supported: Vec<String> = supported.iter().map(|tag| tag.to_string()).collect();
            // Vision names some languages by the language alone ("nl"), some with a region.
            let mut chosen: Vec<Retained<NSString>> = Vec::new();
            for tag in tags {
                let language = tag.split('-').next().unwrap_or(tag);
                let Some(found) = supported.iter().find(|known| *known == tag).or_else(|| {
                    supported
                        .iter()
                        .find(|known| known.split('-').next() == Some(language))
                }) else {
                    return Ok(None);
                };
                chosen.push(NSString::from_str(found));
            }
            request.setRecognitionLanguages(&NSArray::from_retained_slice(&chosen));

            let data = NSData::with_bytes(bytes);
            let handler = VNImageRequestHandler::initWithData_options(
                VNImageRequestHandler::alloc(),
                &data,
                &NSDictionary::new(),
            );
            let as_request: &VNRequest = &request;
            handler
                .performRequests_error(&NSArray::from_slice(&[as_request]))
                .map_err(|error| error.localizedDescription().to_string())?;

            let mut lines = Vec::new();
            for observation in request.results().iter().flat_map(|results| results.iter()) {
                let candidates = observation.topCandidates(1);
                let Some(top) = candidates.firstObject() else {
                    continue;
                };
                let text = top.string().to_string();
                // Vision's boxes are fractions of the picture from its bottom left.
                let line = unsafe { observation.boundingBox() };
                let mut words = Vec::new();
                let mut utf16 = 0usize;
                let mut start: Option<(usize, usize)> = None;
                let push =
                    |from: usize, byte: usize, to: usize, end: usize, words: &mut Vec<Word>| {
                        let range = NSRange::new(from, to - from);
                        let word = &text[byte..end];
                        let placed = unsafe { top.boundingBoxForRange_error(range) }
                            .ok()
                            .map(|found| unsafe { found.boundingBox() });
                        if let Some(found) = placed {
                            words.push(Word {
                                text: word.to_string(),
                                x: found.origin.x,
                                y: 1.0 - found.origin.y - found.size.height,
                                width: found.size.width,
                                height: found.size.height,
                            });
                        }
                    };
                for (byte, c) in text.char_indices() {
                    if c.is_whitespace() {
                        if let Some((from, first)) = start.take() {
                            push(from, first, utf16, byte, &mut words);
                        }
                    } else if start.is_none() {
                        start = Some((utf16, byte));
                    }
                    utf16 += c.len_utf16();
                }
                if let Some((from, first)) = start.take() {
                    push(from, first, utf16, text.len(), &mut words);
                }
                if words.is_empty() {
                    words = spread_words(
                        &text,
                        line.origin.x,
                        1.0 - line.origin.y - line.size.height,
                        line.size.width,
                        line.size.height,
                    );
                }
                lines.push(words);
            }
            Ok(Some(Read {
                reader: "apple-vision".into(),
                lines,
            }))
        })
    }
}

#[cfg(windows)]
mod platform {
    use super::{Read, Word};
    use windows::core::HSTRING;
    use windows::Globalization::Language;
    use windows::Graphics::Imaging::BitmapDecoder;
    use windows::Media::Ocr::OcrEngine;
    use windows::Storage::Streams::{DataWriter, InMemoryRandomAccessStream};
    use windows::Win32::System::WinRT::{RoInitialize, RO_INIT_MULTITHREADED};

    fn text(error: windows::core::Error) -> String {
        error.message().to_string()
    }

    pub fn read(bytes: &[u8], tags: &[&str]) -> Result<Option<Read>, String> {
        // This thread may be new to the Windows Runtime; when it has joined already, that's fine.
        let _ = unsafe { RoInitialize(RO_INIT_MULTITHREADED) };
        // Windows OCR reads one language at a time: the first, which needs its language pack.
        let language = Language::CreateLanguage(&HSTRING::from(tags[0])).map_err(text)?;
        if !OcrEngine::IsLanguageSupported(&language).map_err(text)? {
            return Ok(None);
        }
        let engine = OcrEngine::TryCreateFromLanguage(&language).map_err(text)?;

        let stream = InMemoryRandomAccessStream::new().map_err(text)?;
        let writer = DataWriter::CreateDataWriter(&stream).map_err(text)?;
        writer.WriteBytes(bytes).map_err(text)?;
        writer.StoreAsync().map_err(text)?.join().map_err(text)?;
        writer.FlushAsync().map_err(text)?.join().map_err(text)?;
        writer.DetachStream().map_err(text)?;
        stream.Seek(0).map_err(text)?;
        let decoder = BitmapDecoder::CreateAsync(&stream)
            .map_err(text)?
            .join()
            .map_err(text)?;
        let bitmap = decoder
            .GetSoftwareBitmapAsync()
            .map_err(text)?
            .join()
            .map_err(text)?;
        let width = f64::from(bitmap.PixelWidth().map_err(text)?.max(1));
        let height = f64::from(bitmap.PixelHeight().map_err(text)?.max(1));
        let limit = f64::from(OcrEngine::MaxImageDimension().map_err(text)?);
        if width > limit || height > limit {
            return Ok(None);
        }
        let result = engine
            .RecognizeAsync(&bitmap)
            .map_err(text)?
            .join()
            .map_err(text)?;

        let mut lines = Vec::new();
        for line in result.Lines().map_err(text)? {
            let mut words = Vec::new();
            for word in line.Words().map_err(text)? {
                let rect = word.BoundingRect().map_err(text)?;
                words.push(Word {
                    text: word.Text().map_err(text)?.to_string(),
                    x: f64::from(rect.X) / width,
                    y: f64::from(rect.Y) / height,
                    width: f64::from(rect.Width) / width,
                    height: f64::from(rect.Height) / height,
                });
            }
            lines.push(words);
        }
        Ok(Some(Read {
            reader: "windows-ocr".into(),
            lines,
        }))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_the_languages_as_the_systems_do() {
        assert_eq!(system_languages("nld+eng"), Some(vec!["nl-NL", "en-US"]));
        assert_eq!(system_languages("lat"), None);
    }

    #[test]
    fn spreads_a_line_over_its_words() {
        let words = spread_words("ab  cd", 0.0, 0.5, 0.6, 0.1);
        assert_eq!(words.len(), 2);
        assert_eq!(words[0].text, "ab");
        assert!((words[0].width - 0.2).abs() < 1e-9);
        assert!((words[1].x - 0.4).abs() < 1e-9);
    }
}
