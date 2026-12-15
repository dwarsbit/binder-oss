# Getting started with Binder

Binder keeps the sources of one research project together, from the first
search to the moment you know what each source means for your project.
This guide walks through a binder for a thesis.

## Make a binder

When you open Binder, it shows your binders. Type a name, such as
“Thesis”, and your research question, if you have one yet, and choose
**Create**. The binder is a folder in the Binder folder in your home
folder. To use a folder you already have, choose **Open folder…**.

You can also use Binder in your browser, at scholarkit.app/binder. Sign in
with your free Scholarkit account. Your binders are kept in your account,
so you can open them on any computer. The browser can't reach the Zotero
app on your computer: add from your library at zotero.org instead.

## Sync a binder with your account

In the desktop app, choose **Sign in** at the foot of the sidebar and sign
in with your free Scholarkit account in your browser. Then choose your name
there, and **Sync this binder to your account**. The binder is then in
your account too: open it in your browser, or on another computer. A
binder only syncs when you choose this; the others stay on your computer
only.

While you work, Binder syncs every few seconds, and the status bar says
"Saved and synced". Without a connection, you keep working on your
computer, and Binder catches up when it can.

Your account has room for a limited amount of files. When it is full, your
items and notes still sync, and the files that don't fit, such as large
PDFs, stay on your computer. The status bar says how many. Files over
50 MB always stay on your computer.

To open a binder from your account on this computer, such as one you made
in the browser, find it under **In your account** in the list of binders
and choose **Open here**. It gets a folder in the Binder folder and syncs.

To stop syncing, choose your name, then **Stop syncing this binder**. The
binder stays on your computer and in your account, and the two no longer
change each other.

The research question stays at the top of the sidebar. Click it to change
it. Binder 0.3 will use it to tell you what a source means for your
project.

## Add sources

Choose **Add to binder** in the sidebar, or press Cmd/Ctrl + N. In the
field you can:

- **paste a DOI**, such as `10.1000/jher.2021.0042`: Binder looks up the
  work at Crossref and fills in its title, authors, year and journal
- **paste an ISBN**: Binder looks up the book at Open Library
- **paste an arXiv ID**, such as `arXiv:1706.03762`, or a link to
  arxiv.org: Binder adds the preprint, with its arXiv ID and DOI
- **paste a PubMed ID**, such as `PMID: 31452104` or `PMC6744368`, or a
  link to PubMed: Binder adds the article, with its PubMed ID and DOI. A
  number on its own stays a thought.
- **paste a link**: Binder adds the web page and keeps its text, so you
  can read it in Binder. A link to a PDF adds the PDF.
- **write a thought**: a question for your supervisor, an idea for a
  chapter. Its first line is its title.

Looking up a DOI, an ISBN, an arXiv or PubMed ID needs you to be signed
in to your Scholarkit account: our server asks Crossref, Open Library,
arXiv or PubMed for you.

Under the field, **File…** adds files from your computer, **Note** adds a
note of your own and **Zotero…** adds works from Zotero. You can also drop
files on the window. Each file is copied into the binder, next to its
item, so the binder holds everything.

## Add from Zotero

Turn on Zotero in **Settings**, at the bottom of the sidebar, under
**Sources**: the Zotero app on your computer, or your library at
zotero.org with an API key.
Then choose **Add from Zotero…** in the inbox. Pick a collection and add
all of its works at once, or search for one work. Works that are in the
binder already are left out, so you can add a collection again after it
grew. An item from Zotero opens there with **Open in Zotero**.

## Clip from the web

With the Binder Clipper browser extension, you can save a page straight
into a binder: choose the extension's icon, pick the binder and choose
**Save page**, or right-click the page and choose **Save page to
Binder**. Turn on **Highlight on this page** first to mark passages as
you read; they arrive as highlights on the item. See
[the clipper](clipper.md). Clips need a binder in your Scholarkit account
and a sign-in at scholarkit.app/binder once.

## Go through your inbox

Everything new lands in the **Inbox**. Open an item, look at it, and
choose where it goes at the bottom:

- **To read**: worth reading
- **Reading**: you're reading it
- **Processed**: read, and what it means for your project is written down
- **Set aside**: not for this project, or not now

The next item opens, so you can go through the inbox in one go. A thought
goes to your notes with **Keep in notes**.

## Keep your reading list

The **Reading list** shows every source after the inbox, as a list or as
a board. On the board, drag a card to another column to change its
status. On an item, change its status, kind, authors and other details
in the fields under its title.

## Read and highlight

An item with a PDF, an e-book or a kept web page has **Read** at the top. The source
opens with its highlights and your notes next to it. Zoom with the buttons
at the top, and find text in the source with Cmd/Ctrl + F.

Select text to highlight it. Pick what it is:

- **Claim**: what the authors argue
- **Definition**: how they define a term
- **Method**: how they did the work
- **Finding**: what they found
- **Quote**: words you may want to quote

The highlights are listed next to the source; click one to go back to it.
Drag a highlight into your notes, or choose **Add to notes**: it becomes
a quote with a link to its page. The link opens the source at that page,
also from any other note.

An e-book (EPUB) reads one chapter at a time. **Contents** at the top
lists the chapters, and the end of each chapter leads to the next. A
highlight names its chapter, as `ch. 4`, where a PDF names its page. A
book locked with DRM can't be opened: Binder says so.

A scanned PDF has pictures of its pages and no text, so you can't find,
select or highlight its words. Binder sees this and offers **Recognize
the text** above the pages. Pick the language of the text first. Binder
recognizes the text on your computer, page by page, while you keep
reading, and writes it into the PDF, so other apps find it too. The first
time, Binder downloads the files for that language. Recognized text can
have mistakes: check a quote against the page before you use it. If a
language was wrong, choose **Recognize again…**.

A web page you added before Binder kept pages has **Keep the page text**
under its details. Binder keeps the page's article, without the site's
menus and ads. Keeping pages and adding PDFs from links works in the
desktop app.

## Let the assistant read

The assistant reads a source for you: it proposes what the source is,
sums it up for your research question, says which parts to read closely,
outlines a long source and proposes highlights. It is off until you set
it up in **Settings**, under **Assistant**:

- **A model on your computer**: choose Ollama or LM Studio, and a model
  you have downloaded there. Nothing leaves your computer.
- **A provider**: choose Mistral, OpenAI or Anthropic, paste your own API
  key and choose a model. The text of the sources the assistant reads
  goes to that provider, and Settings names it. Your key is kept in your
  system's credential store. A provider works in the desktop app.
- **Other**: any service that speaks the OpenAI chat API, by its address.

With **Read new sources as they come in** on, the assistant reads each
PDF or web page you add. To have it read one you added before, choose
**Ask the assistant to read it** on the item. **Keep it away** keeps the
assistant from that item, and **Use the assistant in this binder** in
Settings keeps it out of the whole binder.

What the assistant wrote shows under the item's details, marked as the
assistant's and apart from your notes. Nothing in your item changes until
you say so:

- **Proposal**: the kind, title, authors, year and tags it proposes.
  Change what you like, then **Accept**, or **Dismiss** it. An item
  with a proposal has a mark in your inbox.
- **Summary**, **Read closely** and **Outline**: each sentence ends in a
  link to the passage it rests on, which opens the source there. Binder
  checks every passage against the source and leaves out what it can't
  find. **Take over** moves a part to your notes, where it is yours.
- **Proposed highlights**: they show in the reader, dashed, next to your
  own. Keep the ones you want.

A model can still misread a passage. Check what matters against the
source, as you would a note from a fellow student.

## Write notes

Under an item's details you write your notes on it, in blocks: type `/`
for a heading, a list, a quote, a callout, a table or an equation. Type
`@` to cite a work and `[[` to link to another item. Your own notes are
under **Notes** in the sidebar.

`@` finds works in every binder in your Scholarkit account, and in those
shared with you, next to Zotero and BibTeX files. Cursive and Polemic cite
from your binders the same way. A cited work keeps its link to its item:
**Open in Binder** on the citation opens it, and when the item changes the
reference list says so, so you update the copy or keep yours. Choose which
binders to cite from in **Settings**, in **Sources**, under **Your binders**.

Give items tags in the **Tags** field, and find every item with a tag in
the sidebar.

## Map an argument

Select a passage in the reader and click **Map argument** to map the
argument in it, in the notes next to the source: the conclusion, the
reasons for it, objections and replies, as boxes with arrows. Type `/` and
**Argument map** to start one anywhere in your notes.

- Select a box and add a **Reason** or an **Objection** under it, or
  press Tab and Shift+Tab. Drag a box onto another to move it.
- **Link source** links a claim to its words: select them in the text and
  click **Link to (3)**. The source on a box opens the reader there.
- **Unstated** marks a premise the text needs but doesn't say. It shows
  dashed.
- **Standard form** shows the map as numbered premises over a line, with
  the conclusion under it, then the objections and replies.

With the assistant set up, **Map argument** asks it to draft the map. It
links each claim to the words it comes from, checked against the source,
and you keep the map in your notes or discard it. **Check** asks it for
remarks on a map. The assistant never changes a map: you do.

## Gather by topic

Topics are the themes of your research question, such as **Recall** or
**Reading on screen**. Where a tag sorts your sources, a topic gathers
what they say: each topic has a page with everything on it.

- Make a topic with **+** next to **Topics** in the sidebar. Drag
  topics there to put them in order.
- Put a highlight on a topic with **+ Topic** on its card, next to the
  source. Find a topic, tick it, or type a new name.
- Put a whole source, note or thought on a topic in its **Topics** field.

A topic's page starts with your notes on the topic, in blocks. Under
them, **What your sources say** lists its highlights by source, with a
button to add each one to your notes as a quote. Sources on the topic
without highlights on it come next, then your notes and thoughts on it.

Lists can filter on a topic too: an item passes when it is on the topic,
or has a highlight on it. **Export…** at the top of a topic's page saves
it as one Markdown file: your notes, the highlights by source and the
works they come from. Rename or delete a topic with **⋯** on its page:
deleting it takes it off every highlight and item, and keeps them.

Put topics in groups, such as **Reading practices** and **Barriers**,
in the **Group** field on a topic's page. The sidebar shows topics by
group.

The grid button next to **Topics** shows all topics side by side: a row
for each topic, by group, with what it means, and a column for each
source, with how many of its highlights are on the topic. In a binder
with interviews, choose **Interviews**, **Papers** or **Both**: with
interviews alone, one column counts the highlights in all papers. Click
a number to see those passages on the topic's page, or a topic to open
it. **+ Group** starts a group; drag a topic onto a group's heading to
move it there. **Export…** saves the table as Markdown.

**Ask about** a topic, at the top of its page, asks the assistant what
your sources say on it. It answers from the topic's highlights first,
with every quote checked against its source. The assistant can also
propose topics for highlights and sources, as a card: **Add topics**
puts them on.

Topics are new in Binder 0.10. A binder with topics opens in older
versions of Binder to read, not to change: update Binder on each
computer you use.

## Code your interviews

An interview is a source too. In **Add to binder**, choose **Interview**
and drop its transcript: a Word, text or subtitle file (`.docx`, `.txt`,
`.vtt`, `.srt`) from Teams, Zoom, Otter or another tool. Binder finds who
speaks and how often. Give each speaker a code such as P03, not a name,
to keep the participant anonymous, and **Add interview**.

**Read** opens the transcript next to your notes, turn by turn with its
times. Select a passage and choose **Topic** to put it on a topic: the
topic shows beside the turn, and the passage on the topic's page with
your highlights from papers. Search and the assistant read the transcript
too.

The **Interviews** list in the sidebar holds every interview, and the
topics overview shows how many passages of each are on each topic.

To work on in NVivo, ATLAS.ti or MAXQDA, choose **Export…**, **Coded
interviews**: Binder saves a REFI-QDA project (`.qdpx`) with the
transcripts, your topics as codes, topic groups as code groups, and each
passage on a topic coded. Your notes on each topic go along as code
memos, and notes that quote a passage as memos on it. Choose **Whole
binder** to add the papers on a topic, with their text. **Codebook only
(.qdc)** saves the topics alone.

Interviews and topic groups are new in Binder 0.18. A binder with an interview
or a topic group opens in older versions of Binder to read, not to
change.

## Find things

Press Cmd/Ctrl + K to search every item: titles, authors, journals, DOIs,
tags and notes, and the text of every PDF and kept page. A match in a
source opens it at its page. Press Cmd/Ctrl + F to find text in the open
item or source.

## Export your references

Choose **Export…** at the top of a list to save its sources as a file
for other tools. Pick a format:

- **BibTeX**, for LaTeX, and for reference managers such as Zotero and
  Mendeley.
- **RIS**, which Zotero, Mendeley, EndNote and most other reference
  managers import.
- **CSL JSON**, for Pandoc, and other tools that format citations in a
  CSL style.

Export the list you're in, such as your reading list or a tag, or the
whole binder. Every source goes in with its authors, year, journal or
publisher, volume, issue, pages, DOI, ISBN, address and tags. Notes and
thoughts are your own writing and stay out. Each source gets a citation
key from its first author and year, such as `okafor2021`.

**Save…** asks where to save the file. In a browser, **Download** saves
it to your downloads. **Copy** puts the references on the clipboard
instead.

## Your files

In the desktop app, a binder is a folder of Markdown files: `binder.md` with the research
question, and an `items` folder with one file for each item, the original
files next to them, and the highlights and what the assistant wrote each
in a file of their own. You can open the items in Cursive, Obsidian
or any text editor, and keep the folder in a synced folder or in Git.
[The binder format](format.md) says what is in each file.
