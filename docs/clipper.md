# The Binder Clipper

The Binder Clipper is a browser extension that saves papers and web pages
to a binder without leaving the page. A paper is saved with its details,
looked up by its DOI, arXiv ID or PubMed ID; any other page with its
article kept, so you can read it in Binder even offline. The passages you
highlighted while reading go with it. Saves land in a binder in your
Scholarkit account, and sync to Binder on your computer like anything else
you add in the browser. Binder doesn't need to be open.

It works in Chrome, Edge and Firefox (140 or later).

## Install

Install Binder Clipper from your browser's store: the Chrome Web Store
(Chrome), Edge Add-ons (Edge) or Firefox Add-ons (Firefox). Search for
"Binder Clipper".

To try a version that isn't in the stores yet, build it from this
repository and load it unpacked:

```bash
pnpm --filter "@scholarkit/binder^..." build
pnpm --filter @scholarkit/binder build:clipper
```

The first line builds the workspace packages Binder uses, such as
`@scholarkit/contracts`: the Clipper reads their built copies.

The build writes two folders: `apps/binder/dist-clipper` for Chrome and
Edge, and `apps/binder/dist-clipper-firefox` for Firefox.

- **Chrome or Edge**: open `chrome://extensions`, turn on **Developer
  mode**, choose **Load unpacked** and pick `apps/binder/dist-clipper`.
- **Firefox**: open `about:debugging`, choose **This Firefox**, **Load
  Temporary Add-on…** and pick
  `apps/binder/dist-clipper-firefox/manifest.json`.

The Clipper's changes are in [its changelog](../clipper/CHANGELOG.md).

## Sign in

Choose the extension's icon in the toolbar, then **Sign in with
Scholarkit**. A window opens on your Scholarkit account and asks you to
allow **Binder Clipper**; after **Allow** it closes, and you're signed in.
If you don't have an account yet, choose **Create one, free**.

The extension is listed under **Signed-in devices** on your account page,
as "Binder Clipper in Chrome" for example. Sign it out there, or in the
extension's settings.

## Save a page or a paper

Open the Clipper on the page, with its icon or <kbd>Alt</kbd>
<kbd>Shift</kbd> <kbd>B</kbd>. It shows what it found:

- **A paper**: on a journal's page, arXiv or PubMed, the Clipper reads the
  paper's ID from the page and looks its details up through Scholarkit.
  Where the page has no ID, it uses the details the page gives.
- **A web page**: anything else is saved as a web page, with its article
  kept as a file next to the item.

Pick the **binder**, the **status** (**Inbox** or **To read**), add
**tags** or a **note** if you like, and choose **Save**. The Clipper
remembers the binder and the status for next time.

Or right-click a page and choose **Save page to Binder**, or select text
and choose **Save selection to Binder**: these save to the binder you
saved to last, and the selection as a highlight.

## PDFs

When the paper has a PDF, the Clipper offers to save it too, as the item's
file, so you can read and highlight it in Binder:

- **A PDF open in the tab**: saved as you can open it, so a PDF your
  library or the publisher let you in to is saved with that access.
- **A PDF the page links to** as the paper's: fetched with your access to
  the site, like the tab. Where the browser doesn't let the extension
  fetch it, Scholarkit fetches the link instead, which works for open
  access PDFs only.
- **A free copy**: for a paper with a DOI and no PDF on the page, the
  Clipper asks Scholarkit for a free copy that Unpaywall knows.

A PDF that can't be fetched doesn't stop the save: the item is saved
without it, and the Clipper says why. PDFs count toward your storage, up
to 50 MB each.

## Highlight while you read

Turn on **Highlight on this page** at the bottom of the Clipper, then
select text on the page: a small toolbar offers the highlight categories,
such as **Claim** and **Quote**. The highlights are kept in the browser for
that page, shown again when you come back to it, and counted on the
Clipper's icon. They go with the page when you save it.

## A page you saved before

Opened on a page or paper a binder holds already, the Clipper says which
binder, when you added it and its status, and lists its highlights. The
ones you made since are marked **New**: **Add new highlights** sends them
to the item. Saving the same page again never makes a second item: the new
highlights, tags and note go to the one there is.

## A server of your own

By default the Clipper uses scholarkit.app. For a Scholarkit server of
your own, open the Clipper's settings (the gear in its popup), enter the
server's address, such as `https://scholarkit.example.com`, and choose
**Save**. The browser asks for permission to reach that address. Then sign
in again, on that server.

## What the extension can access

The extension reads a page only when you open the Clipper on it or use its
menu there; it doesn't run on other pages or tabs. It sends what you save
to your Scholarkit server and nowhere else: lookups of a paper's details
go through Scholarkit too. Your highlights stay in the browser's own
storage until you save them, and the extension keeps its sign-in there.
That sign-in can only list your binders, make one, save to them and show
what you saved from the page you're on. It can't open your sources, your
other projects or your account.

## Limits

- The Clipper saves to binders in your account. A binder that is
  published from Binder on your computer takes saves there, not from the
  browser.
- A page's article is kept up to 4 MB; larger pages are saved without it.
- Highlights can't be made in the browser's PDF viewer. Save the PDF and
  highlight it in Binder.
