import { describe, expect, it } from "vitest";
import { NO_QUESTION, readItem } from "../binder";
import { highlightLine, readHighlightLines } from "../highlights";
import {
  checkEvents,
  differentKey,
  dismissKey,
  joinNotes,
  matchName,
  nameLine,
  rawEvents,
  readNameLines,
} from "./events";
import {
  isEmpty,
  nameNotes,
  proposedEvents,
  readAssistant,
  withDismissed,
  withNameNotes,
  withProposedEvents,
  writeAssistant,
  type AssistantNote,
} from "./file";
import { passagesOf } from "./passages";
import { findEvents, readWithAssistant, type ReadingInput } from "./reading";
import { withEvents } from "./tools";

const PAGES = [
  "The siege. Spanish troops closed the ring around Leyden in May 1574. Inside the walls the burghers held out under Pieter Adriaansz. van der Werff.",
  "The relief. On 3 October 1574 the fleet of Louis de Boisot sailed into the city over the flooded land. Willem van Oranje had ordered the dikes cut.",
  "Afterwards. The city got a university the next year as its reward.",
];

const passages = passagesOf(PAGES, true);

const known = {
  person: [{ name: "William of Orange", aka: ["the Prince"] }],
  place: [{ name: "Leiden", aka: ["Leyden"] }],
};

describe("matching names", () => {
  it("knows a name or another name of someone in the binder", () => {
    expect(matchName("Leyden", [], known.place)).toEqual({ name: "Leiden", aka: [] });
    expect(matchName("leiden", ["Lugdunum"], known.place)).toEqual({
      name: "Leiden",
      aka: ["Lugdunum"],
    });
  });

  it("asks about a name that may be someone in the binder", () => {
    expect(matchName("Willem van Oranje", [], known.person)).toEqual({
      name: "Willem van Oranje",
      aka: [],
      maybe: "William of Orange",
    });
    expect(matchName("Louis de Boisot", ["Boisot"], known.person)).toEqual({
      name: "Louis de Boisot",
      aka: ["Boisot"],
    });
    expect(matchName("John Smith", [], [{ name: "John Brown", aka: [] }])).toEqual({
      name: "John Smith",
      aka: [],
    });
  });
});

describe("name lines", () => {
  it("reads what it writes", () => {
    const notes = [
      {
        kind: "person" as const,
        name: "Willem van Oranje",
        aka: [],
        maybe: "William of Orange",
      },
      { kind: "place" as const, name: "Leiden", aka: ["Leyden", "Lugdunum"] },
    ];
    const lines = notes.map(nameLine);
    expect(lines).toEqual([
      "- **Person** · Willem van Oranje · maybe [[people/William of Orange]]",
      "- **Place** · Leiden · also: Leyden, Lugdunum",
    ]);
    expect(readNameLines(lines.join("\n"))).toEqual(notes);
  });

  it("joins notes on one name", () => {
    expect(
      joinNotes(
        [{ kind: "place", name: "Leiden", aka: ["Leyden"] }],
        [
          {
            kind: "place",
            name: "Leiden",
            aka: ["Lugdunum"],
            maybe: "Lugdunum Batavorum",
          },
        ],
      ),
    ).toEqual([
      {
        kind: "place",
        name: "Leiden",
        aka: ["Leyden", "Lugdunum"],
        maybe: "Lugdunum Batavorum",
      },
    ]);
  });
});

describe("checking events", () => {
  const context = () => ({
    passages,
    known,
    ids: [] as string[],
    taken: new Set<string>(),
    dismissed: new Set<string>(),
  });
  const raw = rawEvents([
    {
      date: "1574-10-03",
      as_written: "3 October 1574",
      event: "Relief of Leiden",
      people: [{ name: "Louis de Boisot", also: ["Boisot"] }, "Willem van Oranje"],
      places: [{ name: "Leyden" }, "Delft"],
      passage: 2,
      quote: "On 3 October 1574 the fleet of Louis de Boisot sailed into the city",
    },
    // The year is worked out, not in the passage.
    {
      date: "1575",
      as_written: "the next year",
      event: "University founded",
      places: ["Leiden"],
      passage: 3,
      quote: "The city got a university the next year as its reward.",
    },
    // Not in the source.
    {
      date: "1574-05",
      event: "Siege",
      passage: 1,
      quote: "The Spanish laid siege to Leiden in May.",
    },
    // A date that isn't one.
    {
      date: "sometime",
      passage: 1,
      quote: "Spanish troops closed the ring around Leyden",
    },
  ]);

  it("keeps events whose passage is in the source and gives the date", () => {
    const found = checkEvents(raw, context());
    expect(found.unchecked).toBe(3);
    expect(found.events).toHaveLength(1);
    expect(found.events[0]).toMatchObject({
      category: "event",
      page: 2,
      date: "1574-10-03",
      event: "Relief of Leiden",
      people: ["Louis de Boisot", "Willem van Oranje"],
    });
    // Neither Leyden nor Delft is in the passage.
    expect(found.events[0].places).toBeUndefined();
    expect(found.names).toEqual([
      { kind: "person", name: "Louis de Boisot", aka: ["Boisot"] },
      {
        kind: "person",
        name: "Willem van Oranje",
        aka: [],
        maybe: "William of Orange",
      },
    ]);
  });

  it("leaves out what you dismissed, and doesn't ask again about who you said differs", () => {
    const quote = "On 3 October 1574 the fleet of Louis de Boisot sailed into the city";
    const gone = context();
    gone.dismissed.add(dismissKey(quote));
    expect(checkEvents(raw, gone).events).toEqual([]);
    const different = context();
    different.dismissed.add(
      differentKey("person", "Willem van Oranje", "William of Orange"),
    );
    expect(checkEvents(raw, different).names.some((n) => n.maybe)).toBe(false);
  });

  it("writes events as highlight lines with their date and names", () => {
    const [event] = checkEvents(raw, context()).events;
    const line = highlightLine(event);
    expect(line).toBe(
      `- **Event** · p. 2 · 1574-10-03 · Relief of Leiden · “On 3 October 1574 the fleet of Louis de Boisot sailed into the city” · [[people/Louis de Boisot]] [[people/Willem van Oranje]] ^${event.id}`,
    );
    expect(readHighlightLines(line).highlights[0]).toEqual(event);
  });
});

describe("the assistant's file", () => {
  it("keeps proposed events, names, what you dismissed and when it looked", () => {
    let note: AssistantNote = {
      model: "test",
      provider: "Mistral",
      written: "2026-12-21",
      proposal: {},
      parts: [],
    };
    const event = {
      id: "ab12cd",
      category: "event" as const,
      page: 2,
      text: "On 3 October 1574 the fleet of Louis de Boisot sailed into the city",
      date: "1574-10-03",
      event: "Relief of Leiden",
      people: ["Willem van Oranje"],
    };
    note = withProposedEvents(note, [event]);
    note = withNameNotes(note, [
      {
        kind: "person",
        name: "Willem van Oranje",
        aka: [],
        maybe: "William of Orange",
      },
      // Nothing to say: left out.
      { kind: "place", name: "Leiden", aka: [] },
    ]);
    note = withDismissed({ ...note, eventsRead: "2026-12-21" }, ["0abc123"]);
    const text = writeAssistant("Relief.md", note);
    expect(text).toContain("events-read: 2026-12-21");
    expect(text).toContain("## Proposed events\n\n- **Event** · p. 2 · 1574-10-03");
    expect(text).toContain("## Names\n\n- **Person** · Willem van Oranje · maybe");
    const read = readAssistant(text);
    expect(proposedEvents(read)).toEqual([event]);
    expect(nameNotes(read)).toHaveLength(1);
    expect(read.dismissed).toEqual(["0abc123"]);
    expect(read.eventsRead).toBe("2026-12-21");
    // Without proposals it still remembers what you dismissed.
    const spent = withNameNotes(withProposedEvents(read, []), []);
    expect(isEmpty(spent)).toBe(false);
    expect(isEmpty({ ...spent, dismissed: [], eventsRead: "" })).toBe(true);
  });
});

describe("events on the timeline from a card", () => {
  it("adds new ones and dates the highlights named", () => {
    const list = [
      {
        id: "aaaaaa",
        category: "quote" as const,
        page: 1,
        text: "Spanish troops closed the ring",
      },
    ];
    const next = withEvents(list, [
      {
        category: "quote",
        page: 1,
        text: "Spanish troops closed the ring",
        date: "1574-05",
        event: "Siege of Leiden",
        existing: "aaaaaa",
      },
      {
        category: "event",
        page: 2,
        text: "the fleet sailed into the city",
        date: "1574-10-03",
      },
    ]);
    expect(next[0]).toEqual({ ...list[0], date: "1574-05", event: "Siege of Leiden" });
    expect(next[1]).toMatchObject({ category: "event", date: "1574-10-03" });
    expect(next[1].id).not.toBe("aaaaaa");
  });
});

describe("reading for events", () => {
  const item = readItem("Relief.md", "---\nkind: book\ntitle: The relief\n---\n");
  const input = (answer: object): ReadingInput => ({
    item,
    about: NO_QUESTION,
    pages: PAGES,
    pdf: true,
    tags: [],
    highlights: [],
    known,
    linkTo: ({ page }) => `relief.pdf#page=${page}`,
    complete: async () => JSON.stringify(answer),
    model: "test",
    provider: "this computer",
    budget: 100_000,
    written: "2026-12-21",
    signal: new AbortController().signal,
  });
  const events = [
    {
      date: "1574-05",
      as_written: "May 1574",
      event: "Siege of Leiden",
      places: ["Leyden"],
      passage: 1,
      quote: "Spanish troops closed the ring around Leyden in May 1574.",
    },
  ];

  it("proposes events with the rest of what it writes", async () => {
    const reading = await readWithAssistant(input({ summary: [], events }));
    expect(proposedEvents(reading.note)).toMatchObject([
      { date: "1574-05", event: "Siege of Leiden", places: ["Leiden"], page: 1 },
    ]);
    expect(reading.note.eventsRead).toBe("2026-12-21");
  });

  it("looks only for events in a source read before", async () => {
    const found = await findEvents(input({ events }));
    expect(found.events).toHaveLength(1);
    expect(found.unchecked).toBe(0);
  });
});
