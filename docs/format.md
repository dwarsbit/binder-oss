# The binder format

A binder is a folder of Markdown files with the original files next to
them. Binder reads and writes it, and any other tool can too: an item is
a Markdown file with its properties in the front matter, as Cursive and
Obsidian read them. This page says what Binder writes and what it reads.

This is version 8 of the format. Version 1 has been used since Binder
0.1; version 2 adds [topics](#topics), from Binder 0.10; version 3 adds
[the text of a picture](#text-recognized-in-a-picture), from Binder
0.15; version 4 adds [interviews](#an-interview) and
[topic groups](#topics), from Binder 0.18; version 5 adds
[people, places and dates](#people-places-and-dates), from Binder 0.23;
version 6 adds [passages](#passages), from Binder 0.27; version 7 adds
[concepts](#concepts), from Binder 0.27; version 8 adds
[responses](#responses), which no release of Binder writes yet.
Binder writes a newer version only once a binder has what needs it: its
first topic, its first picture's text, its first interview or topic
group, its first person, place or date, its first passage, its first
concept, or its first response. Until then a binder stays at the version it has, and older
Binders keep opening it. Nothing in a binder changes when it moves to a
newer version. The format may still change before Binder 1.0. When it
does, Binder brings an older
binder along the first time it opens it, and says so.

## A binder

```text
Thesis/
├── binder.md
└── items/
    ├── Screen or paper.md
    ├── Screen or paper.pdf
    ├── Screen or paper.highlights.md
    ├── Screen or paper.assistant.md
    ├── The reading student.md
    ├── Where students read.md
    ├── Where students read.html
    ├── Whiteboard after seminar 3.md
    ├── Whiteboard after seminar 3.jpg
    ├── Whiteboard after seminar 3.jpg.scholarkit-text.md
    ├── Interview with P03.md
    ├── Interview with P03.transcript.md
    └── Does an e-reader count as a screen.md
├── topics/
│   ├── Recall.md
│   └── Reading on screen.md
├── people/
│   └── William of Orange.md
├── places/
│   └── Leiden.md
└── concepts/
    ├── Attention.md
    └── Attention.uses.md
```

- The folder's name is the binder's name.
- `binder.md` says that the folder is a binder, and holds its research
  question.
- `items/` holds the items: one Markdown file each, with the original
  file next to it under the same name, and the highlights in it, if
  any, in a file of their own.
- `topics/` holds a file for each topic, with your notes on it: see
  [Topics](#topics).
- `people/` and `places/` hold a file for each person and place, with
  your notes on them: see [People, places and dates](#people-places-and-dates).
- `concepts/` holds a file for each term you follow through the
  sources, with what you decided about its uses in a file next to it:
  see [Concepts](#concepts).
- Binder reads every Markdown file in the folder and the folders in it,
  so an item can live in any folder. It writes new items to `items/`.
- A folder whose name starts with a dot, such as `.git`, is left alone.
  Binder keeps what it can rebuild in `.binder/`: see
  [What Binder can rebuild](#what-binder-can-rebuild).

## `binder.md`

```markdown
---
binder: 1
description: "My thesis on reading in the first term: a survey and a diary study."
sub-questions:
  [
    How much of the assigned reading do they finish?,
    "When do they choose a screen, and when paper?",
  ]
keywords: [academic reading, screen reading]
---

How do first-year students read for their courses, and do they read less
on screen than on paper?
```

| Property             | Value                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------- |
| `binder`             | The version of the format, a whole number. A folder with this property is a binder.                     |
| `assistant`          | `false` keeps the assistant out of this binder. Without it, the assistant is on where you set one up.   |
| `description`        | What the project is about, in a few sentences. From Binder 0.28.                                        |
| `sub-questions`      | The questions the research question falls into, in their order, as a list. From Binder 0.28.            |
| `keywords`           | The project's keywords, as a list. **Find a paper** offers them as searches. From Binder 0.28.          |
| `lists`              | The saved lists in the sidebar: see [Lists](#lists).                                                    |
| `item-order`         | The order of the items in lists you ordered by hand: see [Item order](#item-order). From Binder 0.29.   |
| `topics`             | The order of the topics in the sidebar, by name, as a list: see [Topics](#topics).                      |
| `hidden-suggestions` | Papers you hid from **Suggestions**, by DOI or OpenAlex ID, as a list: see [Suggestions](#suggestions). |

The body is the research question, in Markdown. It can be empty, and so
can what goes with it: the description, the sub-questions and the
keywords. They don't change the binder's version: older versions of
Binder keep them as written.

A folder without `binder.md` opens as a binder too: Binder writes the
file when you first write down the research question.

A binder whose `binder` is higher than the version this Binder knows
opens read-only, with a message to update Binder.

### Lists

A saved list shows the items that pass all of its filters. `lists` holds
them in the order the sidebar shows them, one entry each:

```markdown
---
binder: 1
lists:
  - name: Ready to read
    status: [to-read]
    has-file: true
  - name: Recent articles on methods
    kind: [article]
    tags: [methods, diary study]
    year-from: 2019
    author: Okafor
---
```

| Property       | Value                                                                                                      |
| -------------- | ---------------------------------------------------------------------------------------------------------- |
| `name`         | The list's name, as the sidebar shows it. Each list in a binder has its own name.                          |
| `status`       | Items with one of these statuses, as a list.                                                               |
| `kind`         | Items of one of these kinds, as a list.                                                                    |
| `tags`         | Items with at least one of these tags, as a list.                                                          |
| `topics`       | Items on at least one of these topics, or with a highlight on one, as a list. From version 2.              |
| `year-from`    | Items published in this year or later.                                                                     |
| `year-to`      | Items published in this year or earlier.                                                                   |
| `added-within` | Items added in the last so many days, counting today.                                                      |
| `has-file`     | `true`: items with an original file. `false`: items without one.                                           |
| `author`       | Items with an author whose name holds this text. Upper and lower case count the same.                      |
| `published-in` | Items whose `published-in` holds this text, such as a journal's name. Upper and lower case count the same. |
| `from`         | Where the list looks, as a list: see below. Without it, in this binder.                                    |

In an account, a list can also look in your other binders and in Zotero:

```markdown
- name: On memory
  tags: [memory, recall]
  from:
  - this-binder
  - binder:clx3v9k2p0001 Reading library
  - zotero:users/123456/collections/ABCD2345 Memory chapter
```

- `this-binder` is the binder the list is in. Without it, the list shows
  only what is elsewhere.
- `binder:` and the ID of another binder in your account.
- `zotero:` and a library: `local`, the Zotero app's own library,
  `users/<id>`, your library at zotero.org, or `groups/<id>`, a group
  library. `/collections/<key>` after it stands for one collection.

The name after the first space is for the reader of the file: Binder goes
by the ID, and shows the name a binder has now. A list shows sources from
elsewhere and copies nothing into the binder, until you add one. A source
that is in this binder too shows once, as this binder's. Where Binder can't
look elsewhere, as in a shared binder or without an account, the list shows
this binder's items. A place Binder doesn't know is kept as written.

A list without filters shows every item. A filter Binder doesn't know is
kept as written, and the list then shows no items, so that a newer filter
never shows too much.

Without `lists`, the sidebar shows four lists to start with: **Added this
week** (`added-within: 7`), **Ready to read** (`status: [to-read]`,
`has-file: true`), **Missing a PDF** (`kind: [article, book, chapter]`,
`has-file: false`) and **Books and chapters** (`kind: [book, chapter]`),
and in a binder with interviews **Interviews** (`kind: [interview]`).
Binder writes them into `binder.md` the first time you change a list. A
binder whose lists are written gets **Interviews** after them with its
first interview.
With `lists: []`, the sidebar shows none.

### Item order

A list shows its newest items first, by `added`, until you put them in
an order by hand. `item-order` holds these orders, one entry for each
saved list or status on the reading list:

```markdown
---
binder: 1
lists:
  - name: Ready to read
    status: [to-read]
    has-file: true
item-order:
  - list: Ready to read
    items: [The reading student, Screen or paper]
  - status: reading
    items: [Where students read]
    by-hand: false
---
```

| Property  | Value                                                                                                           |
| --------- | --------------------------------------------------------------------------------------------------------------- |
| `list`    | The name of the saved list the order is for.                                                                    |
| `status`  | The status the order is for, on the reading list: `to-read`, `reading`, `processed` or `set-aside`.             |
| `items`   | The items in their order, as a list: each the name of its file in `items/` without `.md`.                       |
| `by-hand` | `false`: the newest items show first, and the order is kept for later. Without it, the items show in the order. |

An entry has a `list` or a `status`. A name can hold a folder, as in
`Term 1/Screen or paper`, and starts with `./` for an item outside
`items/`. An item of the list that isn't in `items` shows above the ones
that are, the newest first. A name in `items` that isn't in the list now
keeps its place for when it is.

The order stands apart from `lists`, because older versions of Binder
show a list with a property they don't know empty. It doesn't change the
binder's version: older versions keep it as written, and show the newest
items first.

### Suggestions

**Suggestions** (Pro) lists papers outside the binder that its papers
cite, are cited by, or are closest in meaning to, as OpenAlex knows
them. Nothing of it is written to the binder, except the papers you
hide, so they don't come back:

```markdown
---
binder: 2
hidden-suggestions:
  - 10.1037/xap0000045
  - W2741809807
---
```

Each entry is the paper's DOI, in lower case, or its OpenAlex ID for a
paper without one. Older versions of Binder keep the list as written.

## An item

```markdown
---
title: "Screen or paper: how first-year students read course texts"
kind: article
status: to-read
authors: ["Okafor, Nkem", "Brandt, Sofie"]
year: 2021
published-in: Journal of Higher Education Research
volume: 14
issue: 2
pages: 112-131
doi: 10.1000/jher.2021.0042
file: Screen or paper.pdf
zotero: zotero://select/library/items/ABCD2345
tags: [survey, laptops]
added: 2026-11-13
---

My notes on the article, in blocks, as in Cursive.
```

The front matter holds the item's properties, one line each. Binder
writes them in this order and leaves out the ones without a value. Lines
it doesn't know, such as your own properties, are kept as written.

| Property         | Value                                                                                                                                                                                                                                                                 |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`          | The title. Without it, the file name is the title.                                                                                                                                                                                                                    |
| `kind`           | What the item is: `article`, `book`, `chapter`, `webpage`, `lecture`, `slides`, `interview`, `note`, `thought` or `file`. Without it, the item is a `note`.                                                                                                           |
| `status`         | How far you are with it: `inbox`, `to-read`, `reading`, `processed` or `set-aside`. Notes have none.                                                                                                                                                                  |
| `recorded`       | When an interview took place, as `YYYY-MM-DD`. From version 4.                                                                                                                                                                                                        |
| `speakers`       | Who speaks in an interview, as a list, in the order they first speak: `[You, P03]`. From version 4.                                                                                                                                                                   |
| `authors`        | The authors, each as “Family, Given”, or an organization by its name.                                                                                                                                                                                                 |
| `translators`    | Who translated it, each as “Family, Given”.                                                                                                                                                                                                                           |
| `language`       | The language of the text, as a code: `de`, `grc`. Without it, Binder reads the language from the text itself.                                                                                                                                                         |
| `year`           | The year it was published.                                                                                                                                                                                                                                            |
| `published-in`   | The journal, the book a chapter is in, the proceedings or the website.                                                                                                                                                                                                |
| `volume`         | The volume of the journal or series.                                                                                                                                                                                                                                  |
| `issue`          | The issue of the journal.                                                                                                                                                                                                                                             |
| `pages`          | The pages of an article or chapter, as `45-67`.                                                                                                                                                                                                                       |
| `publisher`      | The publisher of a book or report.                                                                                                                                                                                                                                    |
| `doi`            | The DOI, without `https://doi.org/`.                                                                                                                                                                                                                                  |
| `isbn`           | The ISBN of a book.                                                                                                                                                                                                                                                   |
| `arxiv`          | The arXiv ID of a preprint, as `1706.03762`, without its version.                                                                                                                                                                                                     |
| `pmid`           | The PubMed ID of an article.                                                                                                                                                                                                                                          |
| `url`            | The address of a web page, or where the work is online.                                                                                                                                                                                                               |
| `held-by`        | The library, archive or museum that holds the original of a source, by its name.                                                                                                                                                                                      |
| `collection`     | The open collection the source was found in, such as `Internet Archive` or `Europeana`.                                                                                                                                                                               |
| `rights`         | What that collection says about the rights in the scan, such as `Public domain`, `CC BY` or `In copyright`. In words, for the reader: Binder never decides on it.                                                                                                     |
| `file`           | The original file, as a path from the item's own folder. Binder names it after the item and keeps it next to it. An interview's is its transcript.                                                                                                                    |
| `zotero`         | The item in Zotero, as a `zotero://select/…` link that opens it there. `library` is the Zotero app's own library, `groups/<id>` a group library.                                                                                                                      |
| `zotero-version` | The version of the Zotero item when Binder last read it, so Binder can tell when it changed.                                                                                                                                                                          |
| `numbering`      | What passages in the work are numbered in, when its author and title don't say it, such as `stephanus`; `pages` for a work cited by the pages of its own edition: see [Passages](#passages). From version 6.                                                          |
| `cite-as`        | What citations call the work, as `Rep.`, when it isn't its usual short title. From version 6.                                                                                                                                                                         |
| `numbers`        | The work's numbers in the item's file that you checked, as a list: `514a @ 223:0.1089`. `none` when the file has none to read. From version 6.                                                                                                                        |
| `author-pages`   | The pages of the item's file that its authors wrote, when an introduction or notes by others are in it too: `7-244`, `7-` or `-244`. See [By author](#by-author).                                                                                                     |
| `tags`           | Tags, as a list.                                                                                                                                                                                                                                                      |
| `topics`         | The topics the whole item is on, by name, as a list: see [Topics](#topics). From version 2.                                                                                                                                                                           |
| `people`         | The people the whole item is about, by name, as a list: see [People, places and dates](#people-places-and-dates). From version 5.                                                                                                                                     |
| `places`         | The places the whole item is about, by name, as a list. From version 5.                                                                                                                                                                                               |
| `dated`          | When the item itself was written or made, such as a letter or a decree, as a [date](#dates). It puts the item on the timeline. From version 5.                                                                                                                        |
| `added`          | The date the item was added, as `YYYY-MM-DD`.                                                                                                                                                                                                                         |
| `added-by`       | Who added the item, by their name, in a binder shared with others. Binder writes it from 0.9 on, and shows it to the others. An AI app that adds an item through Scholarkit writes its own name, such as `Claude`, and the browser extension writes `Binder Clipper`. |
| `linked`         | The ID that the copies of a source in several of your binders share: see [In several binders](#in-several-binders).                                                                                                                                                   |
| `assistant`      | `false` keeps the assistant away from this item: it doesn't read it or write about it.                                                                                                                                                                                |

The body is your notes on the item, in Markdown, written in Binder's
blocks. A note or a thought has no source: its body is the note.

### In several binders

A source can be in several binders of one account. Each binder has its
own copy of the item and its files, so every folder is complete by
itself, and the copies have the same `linked`:

```markdown
---
title: Screen or paper
kind: article
status: reading
file: Screen or paper.pdf
tags: [methods]
linked: qhzkvbtrmwpxaeydslcu
---
```

Your account keeps the copies in step while each of the binders is yours
alone. These stay the same in all of them:

- the details, from `title` to `author-pages`, without `status`
- the original file, the text recognized in it, and an interview's
  recording and transcript
- the highlights, without the topics, people and places they are on

Each binder has its own `status`, `tags`, `topics`, `people`, `places`,
`added` and `added-by`, its own notes, and what the assistant wrote there.

A [response](#responses) keeps the name of the work it answers. In a binder
that doesn't have that work under the same file name, it stays a
highlight and shows in no debate.

Highlights are kept in step one by one: two made in two binders are both
kept, and one you delete goes from every binder. When the same detail
changes in two binders at once, the last change stays. An item's file
keeps its name in the other binders when its title changes.

Deleting an item takes it from one binder: the others keep theirs. When
you share a binder, its items lose `linked` and its lists lose `from`, so
that nobody sees what else you have. Its items are copies on their own
from then on.

Only binders of the same account keep an item in step. Writing `linked`
in a file by hand links nothing to someone else's binder.

### File names

An item's file is named after its title, without the characters a file
system refuses, and cut at 80 characters. A second item with the same
title gets a number: `Screen or paper 2.md`. When the title changes,
the file, its original file and its highlights get the new name, and
links to them in notes follow.

### Kinds

| `kind`      | Shown as  | What it is                                       |
| ----------- | --------- | ------------------------------------------------ |
| `article`   | Article   | An article in a journal, proceedings or magazine |
| `book`      | Book      | A book, or the scan of one                       |
| `chapter`   | Chapter   | A chapter in an edited book                      |
| `webpage`   | Web page  | A page on the web, kept by its address           |
| `lecture`   | Lecture   | A lecture or talk you attended                   |
| `slides`    | Slides    | The slides of a talk or a course                 |
| `interview` | Interview | An interview you held, by its transcript         |
| `note`      | Note      | A note of your own                               |
| `thought`   | Thought   | A short note that belongs to no source yet       |
| `file`      | File      | Any other file                                   |

### Statuses

| `status`    | Shown as  | Meaning                                                           |
| ----------- | --------- | ----------------------------------------------------------------- |
| `inbox`     | Inbox     | New, not looked at yet. Every new source and thought starts here. |
| `to-read`   | To read   | Worth reading                                                     |
| `reading`   | Reading   | Being read                                                        |
| `processed` | Processed | Read, and what it means for the project is written down           |
| `set-aside` | Set aside | Not for this project, or not now                                  |

## A kept web page

A web page's text can be kept with its item, so it can be read and
highlighted without the site. Binder saves the page's article, without
the site's menus, ads, scripts, styles and images, as an HTML file next to
the item, and points `file` at it:

```markdown
---
title: Where students read
kind: webpage
status: to-read
url: https://example.org/where-students-read
file: Where students read.html
---
```

```html
<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Where students read</title>
    <link rel="canonical" href="https://example.org/where-students-read" />
    <meta name="binder-kept" content="2026-11-13" />
  </head>
  <body>
    <article>
      <h1>Where students read</h1>
      <p>…</p>
    </article>
  </body>
</html>
```

- The page keeps headings, paragraphs, lists, quotes, tables, code,
  emphasis and links. Links point to the web.
- `binder-kept` is the date the page was kept.
- When the link leads to a PDF, the PDF is saved instead, as the
  item's file.

## An e-book

An item's file can be an EPUB, as a publisher sells it, without DRM. Binder
reads it as it is and never changes it. It shows one chapter at a time: a
chapter is a document in the book's reading order (its spine), counted
from 1. Highlights and links name the chapter where a PDF names the page:
see [Highlights](#highlights).

A book added from an EPUB gets its title, authors, year, publisher and
ISBN from the book's own information.

## Text recognized in a scan

A scanned PDF holds pictures of its pages and no text. Binder can
recognize the text on your computer: with the system's own reader on a
Mac (Apple Vision) and on Windows (Windows OCR), and with Tesseract
elsewhere. It writes the text into the PDF as text that isn't drawn,
over the words where they stand, as OCRmyPDF and Tesseract do. The pages look the same, and every app that reads the
PDF's text, Binder included, finds and selects the words.

- Each page's recognized text is a content stream of its own, marked
  with `/BinderText true` in its dictionary. Recognizing again replaces
  these streams and leaves the rest of the page alone.
- The PDF's document information has a `BinderText` entry: the
  languages the text was recognized in, as Tesseract names them (such as
  `nld+eng`), a space, and the date, as `YYYY-MM-DD`.
- Text in the PDF from anywhere else stays as it is.

Binder recognizes the text of every scan in a binder by itself, in the
background, unless **Settings**, **Search** turns that off. It reads a
PDF only when half of its pages or more have no text, and leaves a PDF
with a `BinderText` entry alone.

## Text recognized in a picture

A picture, such as a photo of a whiteboard or of a page, gets its text
in a Markdown file next to it, named after the picture's whole name with
`.scholarkit-text.md` after it: `Whiteboard.jpg` gets
`Whiteboard.jpg.scholarkit-text.md`. Binder writes it in the background,
as it does for scans. The file is not an item: Binder, Cursive and
Polemic keep it out of sight, and it moves and goes away with its
picture. Search and the assistant read it as the picture's text. From
version 3.

```markdown
---
kind: scholarkit-text
of: "Whiteboard.jpg"
sha256: 9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08
read-by: tesseract nld+eng
date: 2026-12-09
---

Reading log: week 1–8
paper vs laptop
```

| Property  | Value                                                                                                                                                                               |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `kind`    | `scholarkit-text`. A file with it holds the text of the file it is named after.                                                                                                     |
| `of`      | The picture's name.                                                                                                                                                                 |
| `sha256`  | The SHA-256 checksum of the picture's bytes when its text was read, in lowercase hex. When the picture changes, Binder reads it again.                                              |
| `read-by` | What read the text, and the languages it was asked for, as Tesseract names them: `tesseract nld+eng`, `apple-vision nld+eng` or `windows-ocr nld+eng`; `mistral-ocr` on our server. |
| `date`    | When the text was read, as `YYYY-MM-DD`.                                                                                                                                            |

The body is the text, line by line as it stands in the picture. A
picture without text gets a file without a body, so Binder doesn't read
it again. `@scholarkit/search/extract` reads and writes these files for
every Scholarkit app.

A scanned PDF read on our server (Plus and Pro, for a binder in your
account) gets the same file, `Scan.pdf.scholarkit-text.md`, with its
pages in the body. Each page follows a line `<!-- page N -->`, counted
from 1. The PDF stays as it is, since the server doesn't know where each
word stands: search and the assistant read a page's text from this file
when the PDF has none, and Binder adds the text to the PDF itself when
you open the scan.

```markdown
---
kind: scholarkit-text
of: "Scan.pdf"
sha256: 2c26b46b68ffc68ff99b453c1d30413413422d706483bfa0f98a5e886266e7ae
read-by: mistral-ocr
date: 2026-12-09
---

<!-- page 1 -->

The student as reader

<!-- page 2 -->

Kept a reading log.
```

## An interview

An interview is an item of kind `interview`, from version 4. Its
transcript is a Markdown file next to it, named after the item with
`.transcript` before `.md`, and `file` points at it:

```markdown
---
title: Interview with P03
kind: interview
status: reading
recorded: 2026-11-04
speakers: [You, P03]
file: Interview with P03.transcript.md
added: 2026-11-05
---

My notes on the interview.
```

```markdown
---
transcript-of: Interview with P03.md
made-by: import
---

[03:12] **You:** When you get a reading for a course, what do you do with it first?

[03:18] **P03:** Honestly, I open it on my phone on the bus.

[03:44] **P03:** Only for the exam texts. Printing at the library costs ten cents a page.
```

| Property        | Value                                                                                       |
| --------------- | ------------------------------------------------------------------------------------------- |
| `transcript-of` | The item, as a path from the transcript's folder                                            |
| `language`      | The language spoken, as a code such as `nl` or `en`. It can be left out.                    |
| `made-by`       | What made the transcript: `import` for a file brought in, or the speech model that wrote it |
| `rapport`       | The recording in Rapport the transcript was made from, by its id. It can be left out.       |

Each turn is a paragraph of its own, in the order they were spoken:

- the time it starts, between `[` and `]`, as `mm:ss`, or `h:mm:ss`
  from an hour on. A transcript without times leaves it out;
- who speaks, in bold, with a colon: `**P03:**`. A turn without a
  speaker leaves it out;
- what they say, on one line.

Binder reads a paragraph it can't read as a turn as a turn's words.
Binder imports Word, text and subtitle files (`.docx`, `.txt`, `.vtt`,
`.srt`) into this form; the file imported from is not kept.

The recording can be kept next to the item, named as the item is, and
`recording` names it: `recording: Interview with P03.m4a`. Binder plays
it above the transcript, from the time of any turn. Rapport keeps it
there when asked; it moves and goes away with its item, as the
transcript does.

Like the highlights file, the transcript is not an item: it moves and
goes away with its item. A highlight in it is placed by the time of its
turn: see [Highlights](#highlights). Rapport writes the moments marked
while recording on a phone as highlights of the sentences said at them,
**Quote**, each on its turn, and in the item's notes as a list of
[links](#a-link-to-a-page) to them, each with its label. Search and the assistant read the
transcript as the interview's text.

## Highlights

The highlights in a source are kept next to its item, in a Markdown file
named after the item with `.highlights` before `.md`:

```markdown
---
highlights-of: Screen or paper.md
---

- **Claim** · p. 4 · “Students who read on paper remembered more of the argument.” ^k3x9q2
- **Method** · p. 2 · “We asked 1,204 first-year students at three universities.” ^b71zdm
- **Quote** · “Reading is slower on screen, but not by much.” · [[Reading on screen]] ^q0w8ea
- **Quote** · p. 223 · ref. 514a–b · “Behold! human beings living in an underground den” ^p7m2xe
- **Event** · p. 168 · 1574-10-03 · Relief of Leiden · “Boisot’s ships reached the starving town on 3 October.” · [[Sieges]] [[people/Louis de Boisot]] [[places/Leiden]] ^v2c7rn
```

| Property        | Value                                           |
| --------------- | ----------------------------------------------- |
| `highlights-of` | The item, as a path from the highlights' folder |

Each highlight is one line of a list, in the order they were made:

- its category in bold: **Claim**, **Definition**, **Method**,
  **Finding**, **Quote**, **Event** (from version 5) or
  **[Response](#responses)** (from version 8), in English whatever the
  interface language;
- `p. N`, the page in a PDF, counted from 1 as the file counts them,
  `ch. N`, the chapter in an e-book, or `t. mm:ss`, the time of the
  turn in an interview's transcript (from version 4); a web page has
  none of them;
- `ref.` and the [passage](#passages) it is in, in the work's own numbers,
  if it has them: `ref. 514a–b`, without `·`, `“` or `”`. From version 6;
- the [date](#dates) of what the passage tells, if it has one, which
  puts it on the timeline. From version 5;
- what happened, in a few words, after its date, if it has one:
  `Relief of Leiden`, on one line and without `·`, `“` or `”`. The timeline
  shows it as the event's title. From version 5;
- the highlighted text between “ and ”, on one line;
- the topics the highlight is on, if any, each as a link to its topic's
  file between `[[` and `]]`, after a `·`, as Obsidian reads them. From
  version 2. The people and places it names follow, as links to their
  files with the folder before the name: `[[people/Louis de Boisot]]`,
  `[[places/Leiden]]`. From version 5;
- `^` and its id: letters and digits, unique in the file.

Binder finds a highlight again by its text, on its page. When the text is
on the page more than once, the first one is highlighted. A line Binder
can't read is kept as written.

An item can get its file later, or another one in place of the one it
has. Its highlights stay: Binder looks for each one in the new file and,
when it finds the text on another page, writes that page. A highlight
whose text isn't in the new file keeps its line as it was. When the item's
file is removed, the highlights file stays, for when a file comes back.

The highlights file is not an item: Binder doesn't show it in a list. It
moves and goes away with its item.

### Responses

A **Response** is a passage in which a source answers another work in the
binder. From version 8, its line says what the passage does and to which
work, before the quote:

```markdown
- **Response** · p. 193 · objects to [[items/Pragmatism]] · Useful to believe isn’t the same as true · “the pragmatist theory of truth is to be condemned on the ground that it does not work.” · [[Truth]] ^t7k2wd
```

- What it does, one of `objects to`, `agrees with`, `builds on` and
  `discusses`, in English whatever the interface language.
- The work it answers, as a link to that item's file without `.md`.
  Binder changes the link when the item is renamed or moved.
- What it says in short, if you wrote that, on one line and without `·`,
  `“` or `”`.

The page, the passage, the date and the event stand before these, and the
topics after the quote, as in any highlight. One work can answer another
several times, and agree in one passage and object in the next. A
response to a work that isn't in the binder stays in the file and shows
in the source, but not in the debate.

Who names whom without a mark is in no file: Binder reads it from the
text of the sources.

### A link to a page

A highlight taken into notes is a quote with a link to its place in the
source, as a Markdown link to the file with the page after `#page=`:

```markdown
> Students who read on paper remembered more of the argument.
> [Okafor and Brandt 2021, p. 4](Screen%20or%20paper.pdf#page=4&highlight=k3x9q2)
```

- `page` is the page, as in the highlights file. An e-book has
  `chapter` instead, as in `#chapter=4&highlight=k3x9q2`, an
  interview's transcript `t` with the turn's time, as in
  `#t=03:44&highlight=q0w8ea`, and a web page none of them.
- `highlight` is the highlight's id. Binder opens the source there, and
  at the page when the highlight is gone.
- Other apps open the file; most PDF readers go to the page.

## Argument maps

An argument map in your notes, on an item or a topic, is a code block
with the language `argdown`: a small part of
[Argdown](https://argdown.org), which other tools read too. Cursive
writes the same block. Adding one doesn't change the binder's version.

````markdown
```argdown
# Why silencing is wrong

[Never silence]: We should never silence an opinion. [On Liberty, ch. 2](On%20Liberty.epub#chapter=2&text=never%20silence)
  <+ [May be true]: The silenced opinion may be true.
    <- [Public authority]: Forbidding error is like any act of authority.
      <- [Survived challenge]: Acting on an opinion is not forbidding its challenge.
  <+ [Possible truth]: Losing a possible truth is a wrong. #unstated
```
````

- `# ` starts the map's title, on the first line.
- Each claim is a line `[Title]: text`. The title names the claim; Binder
  makes it from the first words of the text.
- The first claim is the conclusion. A claim indented two spaces under
  another speaks to it: `<+` is a reason for it, `<-` an objection to
  it. An objection to an objection is a reply.
- A Markdown link at the end of a claim is its place in the source, as
  in [A link to a page](#a-link-to-a-page), with the passage after
  `text=`. A citation such as `[@mill1859, ch. 2]` is one too.
- `#unstated` marks a premise the text leaves out. Binder draws it dashed,
  as "Not in the text".
- Lines Binder doesn't know, such as other Argdown, are kept as they are.

## What the assistant wrote

What the assistant writes about an item is kept next to it, in a Markdown
file named after the item with `.assistant` before `.md`. It is the
assistant's until you take it over: Binder shows it apart from your
notes, marked as the assistant's, and nothing in it changes your item
before you accept it.

```markdown
---
assistant-of: Screen or paper.md
model: mistral-small-latest
provider: Mistral
written: 2026-11-13
proposed-kind: article
proposed-title: "Screen or paper: how first-year students read course texts"
proposed-authors: ["Okafor, Nkem", "Brandt, Sofie"]
proposed-year: 2021
proposed-tags: [survey, recall]
---

## Summary

Students who read on paper remembered more of the argument than students who read on screen. [p. 4](Screen%20or%20paper.pdf#page=4&text=students%20who%20read%20on%20paper%20remembered%20more)

## Read closely

- The comparison of recall after a week, the core of the finding. [p. 4](Screen%20or%20paper.pdf#page=4&text=after%20a%20week)

## Outline

- Introduction: why reading on screen matters for first-year students. [p. 1](Screen%20or%20paper.pdf#page=1&text=first-year%20students%20read)

## Proposed highlights

- **Finding** · p. 4 · “Students who read on paper remembered more of the argument.” ^r4k2pa
```

A source that tells history can have two more parts, and two more
properties:

```markdown
---
assistant-of: Siege and relief.md
model: mistral-large-latest
provider: Mistral
written: 2026-12-21
events-read: 2026-12-21
dismissed: [1x9f0ka, 0c3mzq2]
---

## Proposed events

- **Event** · p. 168 · 1574-10-03 · Relief of Leiden · “On 3 October 1574 the fleet of Louis de Boisot sailed into the city.” · [[people/Louis de Boisot]] [[places/Leiden]] ^k2p9sa

## Names

- **Person** · Louis de Boisot · also: Boisot
- **Person** · Willem van Oranje · maybe [[people/William of Orange]]
```

| Property           | Value                                                         |
| ------------------ | ------------------------------------------------------------- |
| `assistant-of`     | The item, as a path from this file's folder                   |
| `model`            | The model that wrote it                                       |
| `provider`         | Where the model ran: a provider, or `this computer`           |
| `written`          | The date it was written, as `YYYY-MM-DD`                      |
| `proposed-kind`    | The kind the assistant proposes for the item                  |
| `proposed-title`   | The title it proposes                                         |
| `proposed-authors` | The authors it proposes, as a list                            |
| `proposed-year`    | The year it proposes                                          |
| `proposed-tags`    | The tags it proposes, as a list                               |
| `events-read`      | When it last looked for events in the source, as `YYYY-MM-DD` |
| `responses-read`   | When it last looked for responses in the source, likewise     |
| `dismissed`        | Proposals you dismissed, as a list of keys                    |

The `proposed-` properties are the assistant's proposal for the item.
When you accept it, Binder writes the values to the item and takes the
lines out. A proposal that matches the item has none.

The body has up to seven parts, each under its own heading. Binder reads
them by their headings and keeps any other part as written. The headings
are in English whatever the interface language.

- **Summary**: what the source says, written for the binder's research
  question.
- **Read closely**: the parts worth reading closely, as a list.
- **Outline**: the parts of a long source, each with a line on what it
  is about.
- **Proposed highlights**: passages the assistant proposes to highlight,
  in the form of the highlights file. When you keep one, it moves to the
  highlights file.
- **Proposed events**: passages that date something that happened, in
  the form of the highlights file: each an **Event** with its
  [date](#dates), what happened, and the people and places it names. The
  date must be one the passage gives: Binder checks that the year is
  written in the passage or the one next to it, and leaves out the
  others. When you keep one, it moves to the highlights file and shows on
  the timeline.
- **Proposed responses**: passages that answer another work in the
  binder, in the form of the highlights file: each a
  [**Response**](#responses) with what it does and to which work. When you
  keep one, it moves to the highlights file. An older Binder keeps this
  part as it is.
- **Names**: what the assistant says about the people and places on its
  proposed events, one line each: the other names the source uses for
  them after `also:`, and after `maybe` a person or place of the binder
  they may be. A name that is someone's name or other name in the binder
  is written as theirs. When you keep an event, the other names of the
  people and places on it join their files under `also-known-as`. A
  `maybe` is a question: when you say they are the same, the name on the
  proposed events becomes theirs and joins their other names; when you
  say they differ, the line loses the `maybe`.

A key in `dismissed` stands for a highlight, event or response you dismissed, or a
`maybe` you said differs: reading the source again doesn't propose it
again. Binder works it out from the passage's words or the two names;
other apps can leave it as it is. The file stays while it has keys,
`events-read` or `responses-read`, even when nothing is left to keep, and Binder shows
nothing of it.

Every sentence of the summary and every line of the other parts ends in
a link to its passage: the source file with the page after `#page=` (the
chapter after `#chapter=` in an e-book) and the words it rests on after `text=`. Binder checks each passage
against the text of the source before it writes the file, and leaves out
what has none. A link opens the source at the passage. Other apps open
the file; most PDF readers go to the page.

When you take a part over, it moves to your notes on the item, without
the mark, and is yours. The file goes away when nothing is left in it.
Like the highlights file, it is not an item, and it moves and goes away
with its item.

## Topics

A topic is a theme of the research question, such as **Recall** or
**Reading on screen**. Highlights, items and notes are on topics, and a
topic's page brings together what is on it. Topics are part of version 2
of the format.

A topic is a Markdown file in `topics/`, named after the topic:

```markdown
---
kind: topic
about: What students remember of a text, and how it was measured.
group: Outcomes
---

My notes on the topic, in blocks, as in an item.
```

| Property | Value                                                                                                                    |
| -------- | ------------------------------------------------------------------------------------------------------------------------ |
| `kind`   | `topic`. A file with it is a topic, not an item.                                                                         |
| `about`  | One line on what the topic covers, shown as **What it means**. It can be left out.                                       |
| `group`  | The group the topic is in, such as `Barriers`: one line, without commas or brackets. It can be left out. From version 4. |

The body is your notes on the topic. Lines of the front matter Binder
doesn't know are kept as written.

What is on a topic names it:

- an item, a note or a thought, in its `topics` property:
  `topics: [Recall, Reading on screen]`;
- a highlight, at the end of its line: `· [[Recall]] [[Reading on screen]]`.

A topic's name is the name of its file, without the characters a file
system refuses and without `[`, `]`, `|`, `#` and `^`. A topic named on
an item or a highlight without a file of its own is a topic too: Binder
writes its file when you first write notes on it. When a topic gets
another name, its file and every mention of it get the new name. When a
topic is deleted, it goes from every item and highlight, and its file
moves to the trash.

`topics` in `binder.md` holds the order of the topics in the sidebar.
Topics it doesn't name come after those it does, by name. Topics in a
group stand together, the groups in the order of their first topic, and
topics in no group come last, under **Other**. A group is only its name
on its topics: it goes when its last topic leaves it. Binder writes the
format at version 4 when a topic first gets a group.

**Export…**, **Coded interviews** writes the interviews and their topics
as a [REFI-QDA](https://www.qdasoftware.org) project (`.qdpx`) for
NVivo, ATLAS.ti and MAXQDA: each transcript as a text source, a turn a
line (`[03:18] P03: …`), the topics as codes with `about` as their
description, the groups as sets of codes, and each passage on a topic as
a coded selection of the text. Your notes on a topic become a memo on
its code; a note or thought that quotes a passage, a memo on it. **Codebook
only** writes the codes and their groups alone (`.qdc`).

## People, places and dates

The people and places of a research question, such as **William of
Orange** or **Leiden**, and the dates of what happened to them, make
the binder's timeline. They are part of version 5 of the format.

A person is a Markdown file in `people/`, and a place a Markdown file in
`places/`, each named after them:

```markdown
---
kind: person
about: Prince of Orange, stadholder of Holland and Zeeland.
also-known-as: [Orange, the Prince, Willem van Oranje]
lived: 1533-04-24/1584-07-10
---

My notes on him, in blocks, as in an item.
```

| Property          | Value                                                                                                                      |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `kind`            | `person` or `place`. A file with it is a person or a place, not an item.                                                   |
| `about`           | One line on who or what they are. It can be left out.                                                                      |
| `also-known-as`   | Other names the sources use for them, as a list. It can be left out.                                                       |
| `not-the-same-as` | People with a name much like theirs who are someone else, as a list, so that Binder doesn't ask again. It can be left out. |
| `lived`           | When a person lived, as a [date](#dates) from birth to death: `1533/1584`, `../1576` when only the death is known.         |
| `location`        | Where a place is, for the map: latitude and longitude in degrees, `52.16011, 4.49701`. It can be left out.                 |
| `wikidata`        | The Wikidata item a place was found as, `Q43631`. It can be left out.                                                      |
| `whg`             | The World Historical Gazetteer place it was found as instead, by its ID. It can be left out.                               |

The body is your notes. Lines of the front matter Binder doesn't know
are kept as written.

A place's `location` puts it on the map in **Places**. Binder finds it
by the place's name through the Scholarkit server, which asks Wikidata,
and the World Historical Gazetteer when Wikidata doesn't know where it
is; or you type it. The map is drawn from Natural Earth's land, lakes
and rivers, which ship with Binder.

```markdown
---
kind: place
about: City in Holland, besieged 1573–1574.
location: 52.16011, 4.49701
wikidata: Q43631
---
```

What names a person or a place:

- an item, a note or a thought, in its `people` or `places` property:
  `places: [Leiden, Delft]`;
- a highlight, at the end of its line, after its topics:
  `· [[people/Louis de Boisot]] [[places/Leiden]]`.

Their names follow the rules of topic names. A person or place named
without a file of its own is one too: Binder writes its file when you
first write notes on it. When one gets another name, its file and every
mention of it get the new name; when two are the same, merging them
keeps the first, with the other's names under `also-known-as`. When one
is deleted, it goes from every item and highlight, and its file moves to
the trash.

The authors of the binder's sources are people too, by the names in the
items' `authors`: “Rousseau, Jean-Jacques” is
`people/Jean-Jacques Rousseau.md`. An item keeps the name its source
gives. Two spellings are one author when a person's file has the other
under `also-known-as`. The order of the names doesn't matter:
“Kant, Immanuel” and “Immanuel Kant” are one without it.

### Dates

A date is written in the [Extended Date/Time Format](https://www.loc.gov/standards/datetime/)
(EDTF), as far as a source tells it:

| Written           | Means                               |
| ----------------- | ----------------------------------- |
| `1574-10-03`      | 3 October 1574                      |
| `1566-08`         | August 1566                         |
| `1572`            | 1572                                |
| `1566-23`         | autumn 1566 (21 spring … 24 winter) |
| `1566~`           | about 1566                          |
| `1573?`           | 1573, uncertain                     |
| `1572-12/1573-07` | from December 1572 to July 1573     |
| `-0399`           | 399 BC (year 0 is 1 BC)             |

The timeline puts a date at its start, in the calendar the source
writes it in: Binder doesn't convert between calendars.

**Export…**, **Timeline** writes the dated highlights and items as a
CSV file: date, start, end, what happened, the passage, its source and
page, the people, places and topics.

## Passages

Plato is cited by the pages of Stephanus's edition of 1578, Aristotle by
Bekker's of 1831, a play by act, scene and line: `Rep. 514a` is the same
place in every edition and translation. Binder calls such a place a
passage. Passages are part of version 6 of the format.

An item's `numbering` says what its passages are numbered in:

| `numbering` | A passage in it     | Used for                                         |
| ----------- | ------------------- | ------------------------------------------------ |
| `stephanus` | `514a`              | Plato, Plutarch's Moralia                        |
| `bekker`    | `1094a1`            | Aristotle                                        |
| `akademie`  | `4:421`             | Kant, by volume and page of the Akademie edition |
| `ab`        | `A51/B75`           | Kant's first Critique                            |
| `at`        | `AT VII 25`         | Descartes, by Adam and Tannery's edition         |
| `dk`        | `DK 22 B 12`        | The Presocratics, by Diels and Kranz             |
| `section`   | `§ 243`             | Works in numbered sections                       |
| `decimal`   | `4.1212`            | Wittgenstein's Tractatus                         |
| `book`      | `2.37.1`            | Works in books, chapters and sections or lines   |
| `summa`     | `I-II, q. 94, a. 2` | Aquinas's Summa                                  |
| `act`       | `3.1.56`            | Plays                                            |
| `verse`     | `John 13:34`        | The Bible, the Qur'an                            |
| `pages`     | `p. 223`            | A work cited by the pages of its own edition     |

Without the property, Binder goes by the item's authors and title: it
knows the works of Plato, Aristotle, Kant and some hundred other
authors. The property is there only when you chose another one.

A passage is one place, `514a`, a range, `518c–d`, or several with
commas between them, `514a, 517b`. In a range the end says only what
differs from the start.

`numbers` holds the numbers you checked, filled in or corrected in the
item's file, and the first and last one in it. Each is the number, `@`,
the page or chapter it is on, `:`, and how far down that page it stands,
from 0 to 1; on a page with two columns the second goes from 1 to 2. In a
web page or a chapter it is how far into the text it stands. Binder reads
the other numbers from the file when you open it, and keeps to these.
They go when the item gets another file. The passages of the highlights
stay: they are the same in every edition.

## Concepts

A concept is a term you follow through every source of the binder, in
the order the sources were written, to see how its meaning shifts, such
as **virtue** from Aristotle to MacIntyre. Concepts are part of version
7 of the format.

A concept is a Markdown file in `concepts/`, named after the term:

```markdown
---
kind: concept
about: What makes a person good, and what the word is taken to mean.
forms: [virtue, virtues, vertue, virtut*, virtù, Tugend*, ἀρετή]
leave-out: [by virtue of, in virtue of]
---

My notes on the concept, in blocks, as in an item.
```

| Property    | Value                                                                                                         |
| ----------- | ------------------------------------------------------------------------------------------------------------- |
| `kind`      | `concept`. A file with it is a concept, not an item.                                                          |
| `about`     | One line on what the term means. It can be left out.                                                          |
| `forms`     | The spellings, endings and translations to look for, as a list. A form can be several words.                  |
| `leave-out` | Phrases in which the word means something else, as a list. A form inside one isn't a use. It can be left out. |

The body is your notes. Lines of the front matter Binder doesn't know
are kept as written. A concept's name follows the rules of topic names.

### Uses

A use is one sentence of a source that holds a form. Binder finds the
uses on your computer, in the text it keeps of each PDF, e-book, kept
web page and recognized scan, every time it shows a concept. It doesn't
write them down: the files hold only what you decided.

- A form matches whole words. Capitals, accents and breathings don't
  matter, the long s is an s, and `æ`, `œ` and `ß` are `ae`, `oe` and
  `ss`: `arete` finds “aretē”, and `ἀρετή` finds “ἀρετῆς” only with a
  star.
- A form that ends in `*` takes any ending: `Tugend*` finds “Tugenden”
  and “Tugendlehre”. Without it a form is exact.
- A word broken over a line with a hyphen is read as one word.
- A sentence ends at `.`, `!`, `?` or `…` before a space and a capital
  or a digit, but not after an initial or a short word such as `p.` or
  `cf.`. A sentence longer than about 360 characters is cut to the words
  around the form.
- The same sentence twice on a page counts once.
- Notes, highlights, interviews and the text of pictures aren't
  searched: only the sources' own text counts.

A source stands at the date it was written: the item's `dated`
property, as on the timeline. An item without it stands at its `year`,
the year it was published, and Binder marks it as not dated yet.

### What you decided

What you decided about a concept's uses is in a file next to it, named
after it with `.uses.md`:

```markdown
---
concept: Virtue
---

## Senses

- **Excellence of character** · A settled state of character that makes a person good.
- **Useful or agreeable quality** · Whatever others approve of as useful or pleasing.

## Authors

- **Aristotle** · The mean between too much and too little, reached by habit.
  - forms: aretē, ἀρετ*
- **David Hume** · What anyone would be glad to find in a person.

## Uses

- **Excellence of character** · [p. 36](../items/Nicomachean%20Ethics.pdf#page=36) · “Virtue, then, is a state of character concerned with choice, lying in a mean.”
- **Useful or agreeable quality** · [p. 104](../items/Enquiry.pdf#page=104) · other words · “Personal Merit consists altogether in the possession of mental qualities.”

## Left out

- [p. 3](../items/Nicomachean%20Ethics.pdf#page=3) · “The virtue of this edition is its index.”
```

- **Senses** lists the senses you tell apart, in your order: a name in
  bold and, after `·`, one line on what it means. A concept has up to
  eight.
- **Authors** has a line for each author you wrote something on: the name
  of their page in bold and, after `·`, one line on what the term means
  for them. `forms` under it lists the forms that count in their sources
  alone. See [By author](#by-author).
- **Uses** has a line for each use you gave a sense: the sense in bold,
  a [link to its page](#a-link-to-a-page) in the source's file, and the
  sentence between `“` and `”`. A use has one sense. A use without a
  line isn't sorted yet.
- `· other words` after the link marks a passage on the same idea that
  holds none of the forms. It counts as a use because you kept it; its
  sense can be left out.
- **Left out** has a line for each use you took out one by one. It
  doesn't count.
- `dismissed` in the front matter lists short keys of what the
  assistant proposed and you dismissed, so it isn't proposed again.

Binder finds a line's use again by its file and its sentence, without
regard for spaces, capitals and the kind of quotes. When the source's
file is replaced, a sentence the new file still has keeps its sense
wherever it stands now; one it doesn't have stays in the list, marked as
not found. When a sense gets another name, its uses follow; when it is
deleted, its uses are not sorted again. When a concept gets another
name, its files do too; when it is deleted, they move to the trash.
Lines Binder doesn't know are kept as written. The file goes when
nothing is left in it.

### By author

The same uses can be compared by who wrote the sources. A source by two
people counts for both.

- `author-pages` tells which pages of an item's file are the authors'
  own text. A use on another page, such as in a translator's
  introduction, stays a use of the concept over time, but doesn't count
  for the author. Without it, the whole file counts.
- An author's sources are grouped by `language` and `translators`, so
  the words of the original stand apart from those of a translation.
- When an author gets another name, or two turn out to be one person,
  their lines under **Authors** follow.

### What the assistant proposes

What the assistant proposes for a concept is in a third file, named
after it with `.assistant.md`, until you keep or dismiss it:

```markdown
---
assistant-of: Virtue.md
model: mistral-large-latest
provider: Mistral
written: 2026-12-22
---

## Proposed senses

- **Excellence of character** · A settled state of character that makes a person good.
  - [p. 36](../items/Nicomachean%20Ethics.pdf#page=36) · “Virtue, then, is a state of character concerned with choice”

## Proposed uses

- **Excellence of character** · [p. 38](../items/Nicomachean%20Ethics.pdf#page=38) · “Moral virtue comes about as a result of habit.”
- **Useful or agreeable quality** · [p. 104](../items/Enquiry.pdf#page=104) · other words · “Personal Merit consists altogether in the possession of mental qualities.”

## How its use changes

For Aristotle virtue is a settled state of character. [Aristotle, p. 36](../items/Nicomachean%20Ethics.pdf#page=36&text=Virtue%2C%20then%2C%20is%20a%20state%20of%20character)
Hume counts every quality that is useful or agreeable. [Hume, p. 104](../items/Enquiry.pdf#page=104&text=Every%20virtue%20is%20useful%20or%20agreeable)

## How they differ

Aristotle asks what a person is, Hume what others see in them. [Hume, p. 104](../items/Enquiry.pdf#page=104&text=Every%20virtue%20is%20useful%20or%20agreeable)
```

- **Proposed senses** has a line for each sense, as in the uses file,
  with the uses it quotes for it under it. Binder checks each quote
  against the source's text and leaves out a sense without one.
- **Proposed uses** has a line for each use the assistant sorted, as in
  the uses file, and for each passage it found on the same idea in other
  words. Keeping one moves its line to the uses file.
- **How its use changes** is a short note, a sentence a line. Each
  sentence ends in a link to the use it rests on; a sentence the
  assistant gave without a use of the sources is left out.
- **How they differ** is a note of the same kind, on the authors you
  compared.

The front matter is that of [what the assistant wrote](#what-the-assistant-wrote)
about an item. The file goes when nothing is left in it.

**Export as Markdown…** and **Export as CSV…** in a concept's menu
write the concept as Markdown (what it means, its forms, the senses,
your notes and every use by source) or its uses as a CSV file: when the
source was written, the year, whether that date is `dated`, the author,
the source, the page, the form, the sense and the sentence. With
[authors](#by-author), the Markdown also has your line and the words of
each, and the CSV file has the language, the translator and whether the
page is the author's own.

## What Binder can rebuild

`.binder/` holds what Binder works out from the files in the binder, so
it doesn't have to again. Deleting it loses nothing: Binder builds it
again. Leave it out when you share or back up a binder.

| File                   | What it holds                                                                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `.binder/numbers.json` | What stands in the margins of scans whose [passages](#passages) Binder looked for, by file with its size.                                  |
| `.binder/text.json`    | The text of each PDF, e-book and kept web page, by page (by chapter in an e-book), for search. Each file's text is kept with its checksum. |

The assistant finds passages in this text: Binder cuts each page into
passages of a few sentences and looks them up on your computer, so it
doesn't need a file of its own.

## A binder in the account

A binder synced with your Scholarkit account, or made in the browser, is
the same files in your account: each Markdown file as text, and each
other file, such as a PDF or a kept web page, by its bytes. The desktop
app syncs the folder with it, so the folder stays the binder as this page
describes it.

Some things stay in the folder only:

- `.binder/` and any other file or folder whose name starts with a dot
- files over 50 MB, and files that don't fit in your account while it is
  full: the status bar says how many. They go when there is room.
- the history of each item, which the desktop app keeps in its own data
  folder

Which binder in the account a folder syncs with is kept in the app's data
folder too, not in the binder.

An item can move to another binder in the account: **Move to another
binder** takes it there with the files that go with it (its original
file, highlights, what the assistant wrote, an interview's transcript
and recording) and the files of the topics, people and places it is
on that the other binder lacks. A name the other binder has already gets a number, as a
new item's does.

A binder in the account can be shared: its owner invites people to edit
it or to read it. Everyone in it works on the same files, so an item's
status, highlights and notes are the same for each of them. Someone who
can read it gets the files and changes none of them.
