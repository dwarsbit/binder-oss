import { describe, expect, it, vi } from "vitest";
import type { Project } from "@scholarkit/editor/lib/paths";
import { itemsOf, newItemSource } from "./binder";
import { highlightsPathOf, readHighlights } from "./highlights";
import { binderAdder } from "./phone-add";
import { phoneChatHost } from "./phone-chat";
import type { BinderStore } from "./store";

function host() {
  const path = "items/Cooling the city.md";
  let project: Project = {
    name: "Thesis",
    folders: ["items"],
    pages: { [path]: newItemSource({ title: "Cooling the city", kind: "article" }) },
    files: [],
  };
  const store = {
    place: "account",
    writePage: vi.fn(async () => {}),
  } as unknown as BinderStore;
  const write = (page: string, source: string) => {
    project = { ...project, pages: { ...project.pages, [page]: source } };
  };
  const adder = binderAdder({
    store,
    project: () => project,
    commit: (next) => {
      project = next;
    },
  });
  const chat = phoneChatHost({
    store,
    current: () => project,
    write,
    adder,
    readOnly: () => false,
  });
  return { chat, path, project: () => project };
}

describe("phoneChatHost", () => {
  it("keeps what the assistant's cards propose in the binder", async () => {
    const { chat, path, project } = host();
    chat.applyProperties(path, [
      { field: "year", before: "", after: "2023" },
      {
        field: "title",
        before: "Cooling the city",
        after: "Cooling the city: green roofs",
      },
    ]);
    chat.keepHighlights(path, [
      { page: 3, text: "Roofs cool streets.", category: "finding" },
    ]);
    chat.applyTopics([
      { path, title: "Cooling the city", highlight: null, topics: ["Green roofs"] },
    ]);
    const note = await chat.saveNote("Roofs", "Less than trees.\n");
    const [item] = itemsOf(project()).filter((entry) => entry.path === path);
    expect(item).toMatchObject({
      year: "2023",
      title: "Cooling the city: green roofs",
      topics: ["Green roofs"],
    });
    expect(
      readHighlights(project().pages[highlightsPathOf(path)]).highlights,
    ).toMatchObject([{ page: 3, text: "Roofs cool streets.", category: "finding" }]);
    expect(itemsOf(project()).find((entry) => entry.path === note)?.kind).toBe("note");
  });

  it("answers with our model only, and reads no sources in the background", () => {
    const { chat } = host();
    expect(chat.ours()).toBe(true);
    expect(chat.send()).toBeNull();
    expect(chat.canRead(itemsOf(host().project())[0])).toBe(false);
  });
});
