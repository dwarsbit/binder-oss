import { t } from "@scholarkit/i18n";
import { useState, type ReactNode } from "react";
import { BackIcon, CloseIcon, NextIcon, SearchIcon } from "./icons";
import {
  searchSections,
  visibleSections,
  type CardDef,
  type RowDef,
  type SectionDef,
} from "./sections";

/**
 * One setting: the label and a line of explanation on the left, the control on the right.
 * `children` go under it.
 */
export function SettingsRow({
  label,
  description,
  badge,
  control,
  children,
}: {
  label: ReactNode;
  description?: ReactNode;
  badge?: string;
  /** null or left out for a row whose content goes below it. */
  control?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="sk-settings-row">
      <div className="sk-settings-row-line">
        <div className="sk-settings-row-text">
          <p className="sk-settings-row-label">
            {label}
            {badge && <span className="sk-settings-badge">{badge}</span>}
          </p>
          {description && (
            <div className="sk-settings-row-description">{description}</div>
          )}
        </div>
        {control !== null && control !== undefined && (
          <div className="sk-settings-row-control">{control}</div>
        )}
      </div>
      {children}
    </div>
  );
}

/** A card of rows with its title above them. */
export function SettingsCard({
  title,
  children,
  label,
}: {
  title?: ReactNode;
  children: ReactNode;
  /** For screen readers, when the card has no title. */
  label?: string;
}) {
  return (
    <section className="sk-settings-card" aria-label={label}>
      {title && <h4 className="sk-settings-card-title">{title}</h4>}
      {children}
    </section>
  );
}

function Row({ row }: { row: RowDef }) {
  return (
    <SettingsRow
      label={row.label}
      description={row.description}
      badge={row.badge}
      control={row.control}
    >
      {row.after}
    </SettingsRow>
  );
}

function Card({ card }: { card: CardDef }) {
  if (card.content !== undefined && card.bare) return <>{card.content}</>;
  return (
    <SettingsCard title={card.title}>
      {card.content !== undefined
        ? card.content
        : card.rows.map((row) => <Row key={row.id} row={row} />)}
    </SettingsCard>
  );
}

export interface SettingsProps {
  /** Every section the app has, shared and its own; the dialog puts them in order. */
  sections: SectionDef[];
  /** The section on show. One that isn't there shows the first. */
  section: string;
  onSectionChange: (id: string) => void;
  /** The app, named above its own sections. */
  app: { name: string; icon?: ReactNode };
  /** The heading, such as the app dialog's own title element. Default: "Settings". */
  title?: ReactNode;
  /** At the foot of the section list: the app and its version. */
  footer?: ReactNode;
  /** Draws the close button. */
  onClose?: () => void;
  /** On a narrow screen, open on the section rather than on the list of sections. */
  startOnSection?: boolean;
}

/**
 * The settings dialog's body: the section list with search on the left, the section's cards on
 * the right. Under about 640px wide the list is the first screen and a section opens over it,
 * with a back arrow. The app's own dialog holds it: it gives the size, the backdrop, Escape and
 * the focus trap.
 */
export function Settings({
  sections,
  section,
  onSectionChange,
  app,
  title,
  footer,
  onClose,
  startOnSection = false,
}: SettingsProps) {
  const [query, setQuery] = useState("");
  // On a narrow screen: the list, or the section opened from it.
  const [opened, setOpened] = useState(startOnSection);
  // A section picked from inside the dialog (a link in a row) opens it on a narrow screen too.
  const [shownSection, setShownSection] = useState(section);
  if (shownSection !== section) {
    setShownSection(section);
    setOpened(true);
  }

  const { shared, own } = visibleSections(sections);
  const all = [...shared, ...own];
  const active = all.find((s) => s.id === section) ?? all[0];
  const searching = query.trim().length > 0;
  const hits = searching ? searchSections(all, query) : [];

  const pick = (id: string) => {
    setQuery("");
    setOpened(true);
    onSectionChange(id);
  };

  const item = (s: SectionDef) => (
    <button
      key={s.id}
      type="button"
      className="sk-settings-item"
      aria-current={s.id === active?.id && !searching ? "page" : undefined}
      onClick={() => pick(s.id)}
    >
      {s.icon}
      <span>{s.label}</span>
      <span className="sk-settings-item-next">
        <NextIcon />
      </span>
    </button>
  );

  return (
    <div
      className="sk-settings"
      data-view={searching ? "search" : opened ? "section" : "list"}
    >
      <div className="sk-settings-body">
        <nav className="sk-settings-nav" aria-label={t("Settings sections")}>
          <div className="sk-settings-title">{title ?? <h2>{t("Settings")}</h2>}</div>
          <label className="sk-settings-search">
            <SearchIcon />
            <input
              type="search"
              value={query}
              placeholder={t("Search settings")}
              aria-label={t("Search settings")}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <div className="sk-settings-list">
            {shared.map(item)}
            {own.length > 0 && (
              <>
                <p className="sk-settings-group">
                  {app.icon}
                  {app.name}
                </p>
                {own.map(item)}
              </>
            )}
          </div>
          {footer && <p className="sk-settings-footer">{footer}</p>}
        </nav>
        <div
          key={searching ? "search" : active?.id}
          className="sk-settings-main"
          role="region"
          aria-label={searching ? t("Search results") : active?.label}
        >
          {searching ? (
            <>
              <div className="sk-settings-heading">
                <h3>{t("Search results")}</h3>
              </div>
              {hits.length === 0 ? (
                <p className="sk-settings-empty">
                  {t("No settings match “{query}”.", { query: query.trim() })}
                </p>
              ) : (
                hits.map((hit) => (
                  <SettingsCard key={hit.section.id} title={hit.section.label}>
                    {hit.rows.map((row) => (
                      <Row key={row.id} row={row} />
                    ))}
                  </SettingsCard>
                ))
              )}
            </>
          ) : active ? (
            <>
              <div className="sk-settings-heading">
                <button
                  type="button"
                  className="sk-settings-icon-button sk-settings-back"
                  aria-label={t("All settings")}
                  title={t("All settings")}
                  onClick={() => setOpened(false)}
                >
                  <BackIcon />
                </button>
                <h3>{active.label}</h3>
              </div>
              {active.intro && <p className="sk-settings-intro">{active.intro}</p>}
              {active.cards.map((card) => (
                <Card key={card.title} card={card} />
              ))}
            </>
          ) : null}
        </div>
      </div>
      {onClose && (
        <button
          type="button"
          className="sk-settings-icon-button sk-settings-close"
          aria-label={t("Close")}
          title={t("Close")}
          onClick={onClose}
        >
          <CloseIcon />
        </button>
      )}
    </div>
  );
}
