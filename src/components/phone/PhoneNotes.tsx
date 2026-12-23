import { useEffect, useMemo, useRef, useState, type SyntheticEvent } from "react";
import type { Editor as TiptapEditor } from "@tiptap/core";
import {
  Bold,
  Italic,
  KeyboardOff,
  List,
  ListOrdered,
  ListTodo,
  Quote,
  Undo2,
} from "lucide-react";
import { KeyboardBar, KeyboardButton } from "@scholarkit/mobile";
import { Editor } from "@scholarkit/editor/components/Editor";
import {
  toggleBlock,
  useEditorFocus,
  useFieldFocus,
} from "@scholarkit/editor/lib/editor-focus";
import { linkablePages, linkIndex, relativeHref } from "@scholarkit/editor/lib/links";
import { parentOf, type Project } from "@scholarkit/editor/lib/paths";
import { WorkspaceProvider, type Workspace } from "@scholarkit/editor/lib/workspace";
import { t } from "@scholarkit/i18n";
import { BINDER_FILE, isCompanionPath } from "@/lib/binder";

/** The blocks the phone's slash menu offers: the ones written with text alone. */
const BLOCKS = new Set([
  "text",
  "heading-1",
  "heading-2",
  "heading-3",
  "bulleted-list",
  "numbered-list",
  "to-do",
  "quote",
  "callout",
  "toggle",
  "divider",
  "page-link",
]);
const offers = (item: { id: string }) => BLOCKS.has(item.id);

/** The Markdown as `readPage` gives it back once it is in the file. */
const asRead = (markdown: string) => markdown.replace(/^\n+/, "");

/**
 * An item's notes on the phone: its blocks, as in the browser, written in place. A tap on a link
 * follows it.
 */
export function PhoneNotes({
  project,
  path,
  markdown,
  readOnly,
  onChange,
  onLink,
  onOpenItem,
  fileUrl,
}: {
  project: Project;
  /** The item the notes are on. */
  path: string;
  markdown: string;
  readOnly?: boolean;
  onChange: (markdown: string) => void;
  /** Follows a link of the notes, as it is written there. */
  onLink: (href: string) => void;
  /** Opens another item of the binder, as a `[[link]]` does. */
  onOpenItem: (path: string) => void;
  /** An address the window can show one of the binder's files at. */
  fileUrl: (path: string) => Promise<string | null>;
}) {
  const editorRef = useRef<TiptapEditor | null>(null);
  const [editor, setEditor] = useState<TiptapEditor | null>(null);
  // The editor fills the ref as it mounts, before this runs.
  useEffect(() => setEditor(editorRef.current), []);

  // Notes that aren't what was last written here changed elsewhere, and come in.
  const [known, setKnown] = useState(markdown);
  const [remote, setRemote] = useState(0);
  if (markdown !== known) {
    setKnown(markdown);
    setRemote((n) => n + 1);
  }

  const latest = useRef({ onLink, onOpenItem });
  useEffect(() => {
    latest.current = { onLink, onOpenItem };
  });
  const { pages, files } = project;
  const workspace = useMemo<Workspace>(
    () => ({
      pages: linkablePages({ name: "", folders: [], pages }).filter(
        (page) => page.path !== BINDER_FILE && !isCompanionPath(page.path),
      ),
      index: linkIndex(pages),
      active: path,
      openPage: (to) => latest.current.onOpenItem(to),
      createPage: () => {},
      files: new Set(files ?? []),
      filesVersion: 0,
      fileUrl,
      openFile: (file) => latest.current.onLink(relativeHref(parentOf(path), file)),
      addFiles: async () => [],
      canAddFiles: false,
      arguments: {
        openSource: (source) => {
          const href = /^\[[^\]]*\]\(([^)\s]+)\)$/.exec(source)?.[1];
          if (href) latest.current.onLink(href);
        },
      },
    }),
    [pages, files, path, fileUrl],
  );

  /** The link under a tap: none while text is selected, which is being edited. */
  const linkAt = (event: SyntheticEvent) => {
    const link = (event.target as Element).closest?.(".doc a[href]");
    return link && window.getSelection()?.isCollapsed !== false
      ? link.getAttribute("href")
      : null;
  };

  if (readOnly && !markdown.trim())
    return <p className="binder-phone-note">{t("No notes.")}</p>;

  return (
    <>
      <div
        className="binder-phone-notes"
        // A tap on a link doesn't open the keyboard first.
        onMouseDownCapture={(event) => {
          if (linkAt(event) !== null && !editor?.isFocused) event.preventDefault();
        }}
        onClickCapture={(event) => {
          const href = linkAt(event);
          if (href === null) return;
          event.preventDefault();
          event.stopPropagation();
          onLink(href);
        }}
      >
        <WorkspaceProvider value={workspace}>
          <Editor
            markdown={markdown}
            remote={remote}
            readOnly={readOnly}
            editorRef={editorRef}
            offers={offers}
            phone
            placeholder={t("Your notes on this item")}
            onChange={(change) => {
              const next = asRead(change.markdown);
              setKnown(next);
              onChange(next);
            }}
          />
        </WorkspaceProvider>
      </div>
      {!readOnly && <NotesBar editor={editor} />}
    </>
  );
}

/** The bar on top of the keyboard while the notes are written. */
function NotesBar({ editor }: { editor: TiptapEditor | null }) {
  const focused = useEditorFocus(editor);
  // In a field of a block, such as a claim of an argument map, only Hide the keyboard applies.
  const inField = useFieldFocus(editor);
  if (!editor) return null;
  return (
    <KeyboardBar open={focused || inField} label={t("Formatting")}>
      {!inField && (
        <>
          <KeyboardButton
            label={t("Bold")}
            pressed={editor.isActive("bold")}
            onPress={() => editor.chain().focus().toggleBold().run()}
          >
            <Bold aria-hidden />
          </KeyboardButton>
          <KeyboardButton
            label={t("Italic")}
            pressed={editor.isActive("italic")}
            onPress={() => editor.chain().focus().toggleItalic().run()}
          >
            <Italic aria-hidden />
          </KeyboardButton>
          <KeyboardButton
            label={t("Bulleted list")}
            pressed={editor.isActive("bulletList")}
            onPress={() => toggleBlock(editor, "bulleted-list")}
          >
            <List aria-hidden />
          </KeyboardButton>
          <KeyboardButton
            label={t("Numbered list")}
            pressed={editor.isActive("orderedList")}
            onPress={() => toggleBlock(editor, "numbered-list")}
          >
            <ListOrdered aria-hidden />
          </KeyboardButton>
          <KeyboardButton
            label={t("To-do list")}
            pressed={editor.isActive("taskList")}
            onPress={() => toggleBlock(editor, "to-do")}
          >
            <ListTodo aria-hidden />
          </KeyboardButton>
          <KeyboardButton
            label={t("Quote")}
            pressed={editor.isActive("blockquote")}
            onPress={() => toggleBlock(editor, "quote")}
          >
            <Quote aria-hidden />
          </KeyboardButton>
          <KeyboardButton
            label={t("Undo")}
            onPress={() => editor.chain().focus().undo().run()}
          >
            <Undo2 aria-hidden />
          </KeyboardButton>
        </>
      )}
      <KeyboardButton
        label={t("Hide the keyboard")}
        onPress={() =>
          inField
            ? (document.activeElement as HTMLElement | null)?.blur()
            : editor.commands.blur()
        }
      >
        <KeyboardOff aria-hidden />
      </KeyboardButton>
    </KeyboardBar>
  );
}
