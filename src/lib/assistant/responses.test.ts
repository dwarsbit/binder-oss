import { describe, expect, it, vi } from "vitest";
import { NO_QUESTION, readItem } from "../binder";
import type { Highlight } from "../highlights";
import {
  isEmpty,
  proposedResponses,
  readAssistant,
  withDismissed,
  withProposedResponses,
  writeAssistant,
  type AssistantNote,
} from "./file";
import { passagesOf } from "./passages";
import { findResponses, type ResponsesInput } from "./reading";
import { checkResponses, MOST_RESPONSES, rawResponses, responseKey } from "./responses";

const PAGES = [
  "Of the weather. It rained for days and nobody said a word about philosophy at all.",
  "Mr. James holds that the true is the useful. I think that the pragmatist theory of truth is to be condemned.",
  "Of the sea. The ship left the harbour early and the passengers slept until noon.",
  "Of the hills. The road went up between the pines and nobody met us on the way there.",
];
const WORKS = [
  { id: "W1", link: "items/Pragmatism", label: "James, Pragmatism, 1907" },
];
const QUOTE = "the pragmatist theory of truth is to be condemned";
const FOUND = {
  to: "W1",
  does: "objects",
  in_short: "Useful isn’t true.",
  quote: QUOTE,
};

const check = (raw: unknown, more: { taken?: string[]; dismissed?: string[] } = {}) =>
  checkResponses(rawResponses(raw), {
    passages: passagesOf(PAGES, true),
    works: WORKS,
    ids: [],
    taken: new Set(more.taken),
    dismissed: new Set(more.dismissed),
  });

describe("responses the model proposes", () => {
  it("rest on words that are in the source, and answer a work of the binder", () => {
    const { responses, unchecked } = check([
      FOUND,
      { ...FOUND, to: "W9" },
      { ...FOUND, does: "mentions" },
      { ...FOUND, quote: "words that stand nowhere in this source" },
    ]);
    expect(responses).toMatchObject([
      {
        category: "response",
        page: 2,
        text: QUOTE,
        response: {
          does: "objects",
          to: "items/Pragmatism",
          short: "Useful isn’t true",
        },
      },
    ]);
    expect(unchecked).toBe(3);
  });

  it("aren't proposed again once marked, proposed or dismissed", () => {
    const key = responseKey(check([FOUND]).responses[0]);
    expect(check([FOUND, FOUND]).responses).toHaveLength(1);
    expect(check([FOUND], { taken: [key] }).responses).toEqual([]);
    expect(check([FOUND], { dismissed: [key] }).responses).toEqual([]);
  });

  it("are a few for each work", () => {
    const words = PAGES.join(" ").split(" ");
    const many = Array.from({ length: 12 }, (_, i) => ({
      ...FOUND,
      quote: words.slice(i, i + 4).join(" "),
    }));
    expect(check(many).responses.length).toBeLessThanOrEqual(MOST_RESPONSES);
  });
});

describe("looking for responses", () => {
  const input = (complete: ResponsesInput["complete"]): ResponsesInput => ({
    item: readItem(
      "items/Essays.md",
      '---\ntitle: Essays\nkind: book\nauthors: ["Russell, Bertrand"]\nfile: Essays.pdf\n---\n',
    )!,
    about: NO_QUESTION,
    pages: PAGES,
    pdf: true,
    tags: [],
    highlights: [],
    linkTo: ({ page }) => `Essays.pdf#page=${page}`,
    works: WORKS,
    names: (text) => text.includes("James"),
    complete,
    model: "test",
    provider: "this computer",
    budget: 24_000,
    written: "2026-12-29",
    signal: new AbortController().signal,
  });

  it("sends the passages that name an author, with the ones around them", async () => {
    const complete = vi.fn<ResponsesInput["complete"]>(async (messages) => {
      const prompt = String(messages[messages.length - 1].content);
      expect(prompt).toContain("W1: James, Pragmatism, 1907");
      expect(prompt).toContain("Mr. James holds");
      expect(prompt).not.toContain("Of the hills");
      return JSON.stringify({ responses: [FOUND] });
    });
    const found = await findResponses(input(complete));
    expect(complete).toHaveBeenCalledTimes(1);
    expect(found.responses).toHaveLength(1);
  });

  it("asks nothing where no author is named", async () => {
    const complete = vi.fn<ResponsesInput["complete"]>();
    const found = await findResponses({ ...input(complete), names: () => false });
    expect(found).toEqual({ responses: [], unchecked: 0 });
    expect(complete).not.toHaveBeenCalled();
  });
});

describe("responses in the assistant's file", () => {
  const NOTE: AssistantNote = {
    model: "m",
    provider: "p",
    written: "2026-12-29",
    proposal: {},
    parts: [],
  };
  const response: Highlight = {
    id: "k2p9sa",
    category: "response",
    page: 2,
    text: QUOTE,
    response: { does: "objects", to: "items/Pragmatism", short: "Useful isn’t true" },
  };

  it("are written and read back", () => {
    const text = writeAssistant("items/Essays.md", {
      ...withProposedResponses(NOTE, [response]),
      responsesRead: "2026-12-29",
    });
    expect(text).toContain("responses-read: 2026-12-29");
    expect(text).toContain(
      `## Proposed responses\n\n- **Response** · p. 2 · objects to [[items/Pragmatism]] · Useful isn’t true · “${QUOTE}” ^k2p9sa`,
    );
    const note = readAssistant(text);
    expect(proposedResponses(note)).toEqual([response]);
    expect(note.responsesRead).toBe("2026-12-29");
  });

  it("keep the file while it says what was read or dismissed", () => {
    expect(isEmpty(withProposedResponses(NOTE, []))).toBe(true);
    expect(isEmpty({ ...NOTE, responsesRead: "2026-12-29" })).toBe(false);
    expect(isEmpty(withDismissed(NOTE, [responseKey(response)]))).toBe(false);
  });
});
