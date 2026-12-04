import { Loader2 } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { isDesktop, openExternal } from "@scholarkit/editor/lib/platform";
import { BUTTON } from "@scholarkit/editor/components/Dialog";
import type { AssistantLayout } from "@scholarkit/assistant";
import {
  assistantSnapshot,
  canRun,
  choosable,
  isLocalUrl,
  NO_ASSISTANT,
  providerById,
  receiverOf,
  saveAssistant,
  sourceOf,
  subscribeAssistant,
  type AssistantSettings as Settings,
  type AssistantSource,
} from "@/lib/assistant/providers";
import { hasKey, listModels, setKey } from "@/lib/assistant/transport";
import { t, tn } from "@scholarkit/i18n";
import { Select } from "@scholarkit/editor/components/Select";
import { cn } from "@scholarkit/editor/lib/cn";
import {
  MemorySettings,
  SettingsCard,
  SettingsRow,
  Switch,
} from "@scholarkit/settings";
import type { MemoryHere } from "@scholarkit/editor/lib/memory";

const FIELD =
  "h-7 w-full rounded-md border bg-background px-2 text-[13px] outline-none focus:border-ring";
const OTHER = "__other__";

/** The Assistant section's line under its title: what it does, and where it answers from. */
export function assistantIntro(account: boolean): string {
  return [
    t(
      "Ask the assistant about all your sources: it answers with quotes it checked against them, finds papers and proposes notes, properties and highlights for you to keep. It also reads new sources in the background.",
    ),
    account
      ? t(
          "It runs on our model with Plus and Pro, or on your own provider or a model on this computer.",
        )
      : isDesktop
        ? t(
            "Without a Scholarkit account, it runs on your own provider or a model on this computer.",
          )
        : t(
            "In the browser it works with a model on this computer; for a provider, use the desktop app.",
          ),
  ].join(" ");
}

type Loaded =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "ok"; models: string[] }
  | { state: "error"; message: string };

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/**
 * The assistant's settings: a provider with your own key, or a model on
 * this computer, and whether this binder lets it in. Says where your
 * material goes.
 */
export function AssistantSettings({
  binderOn,
  onBinderOn,
  memory,
  binderName,
  onPlans,
  account = false,
}: {
  binderOn: boolean;
  onBinderOn: (on: boolean) => void;
  /** The assistant's memory in this binder, with an account. */
  memory?: MemoryHere;
  /** The binder's name, for its memory setting. */
  binderName?: string;
  /** Opens the plans, for memory on Free. */
  onPlans?: () => void;
  /** Whether a Scholarkit account is signed in: our model needs one. */
  account?: boolean;
}) {
  const settings = useSyncExternalStore(subscribeAssistant, assistantSnapshot);
  const source = sourceOf(settings, account);
  const ours = source === "scholarkit";
  // The provider's fields show while it answers, or when there is no account.
  const provider = ours ? null : providerById(settings.provider);
  const [loaded, setLoaded] = useState<Loaded>({ state: "idle" });
  const [keyKept, setKeyKept] = useState<boolean | null>(null);
  const [typing, setTyping] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const save = (next: Partial<Settings>) => saveAssistant({ ...settings, ...next });

  // Whether a key is kept for the provider: asked of the credential store.
  useEffect(() => {
    let current = true;
    if (provider && isDesktop)
      void hasKey(provider.id).then((kept) => current && setKeyKept(kept));
    return () => {
      current = false;
    };
  }, [provider]);

  const load = async (from: Settings) => {
    if (!from.baseUrl.trim()) return;
    setLoaded({ state: "loading" });
    try {
      setLoaded({ state: "ok", models: await listModels(from) });
    } catch (error) {
      setLoaded({ state: "error", message: messageOf(error) });
    }
  };

  const choose = (id: string) => {
    const next = providerById(id);
    setLoaded({ state: "idle" });
    setTyping(false);
    setKeyKept(null);
    if (!next) {
      saveAssistant({
        ...NO_ASSISTANT,
        auto: settings.auto,
        source: settings.source,
        layout: settings.layout,
      });
      return;
    }
    const saved: Settings = {
      ...settings,
      provider: next.id,
      baseUrl: next.baseUrl ?? "",
      model: next.models[0] ?? "",
    };
    saveAssistant(saved);
    if (!next.needsKey && next.baseUrl) void load(saved);
  };

  const keepKey = async (value: string) => {
    if (!provider || !value.trim()) return;
    setProblem(null);
    try {
      await setKey(provider.id, value);
      setKeyKept(true);
      void load(settings);
    } catch (error) {
      setProblem(messageOf(error));
    }
  };

  const forgetKey = async () => {
    if (!provider) return;
    try {
      await setKey(provider.id, "");
      setKeyKept(false);
    } catch (error) {
      setProblem(messageOf(error));
    }
  };

  const known = provider?.models ?? [];
  const fetched = loaded.state === "ok" ? loaded.models : [];
  const options = [...known, ...fetched.filter((m) => !known.includes(m))];
  const listed = settings.model !== "" && options.includes(settings.model);
  const other = typing || (settings.model !== "" && !listed);
  const receiver = receiverOf(settings, account);
  const local = provider !== null && !provider.needsKey && provider.id !== "custom";

  const control = cn(FIELD, "w-48");

  return (
    <>
      <SettingsCard title={t("Answers")}>
        {account && (
          <SettingsRow
            label={t("Answers from")}
            description={t(
              "Our model comes with Plus and Pro and isn't trained on what you send. Your own provider works on every plan.",
            )}
            control={
              <Select
                id="assistant-source"
                aria-label={t("Answers from")}
                className={control}
                value={source}
                options={[
                  { value: "scholarkit", label: t("Scholarkit AI (Plus and Pro)") },
                  {
                    value: "own",
                    label: isDesktop
                      ? t("Your provider or a model on this computer")
                      : t("A model on this computer"),
                  },
                ]}
                onChange={(next) => save({ source: next as AssistantSource })}
              />
            }
          />
        )}
        <SettingsRow
          label={t("Show it as")}
          description={t(
            "A floating bar, or a panel on the right with the whole conversation.",
          )}
          control={
            <Select
              id="assistant-layout"
              aria-label={t("Show it as")}
              className={control}
              value={settings.layout}
              options={[
                { value: "floating", label: t("A bar over the binder") },
                { value: "docked", label: t("A panel on the right") },
              ]}
              onChange={(next) => save({ layout: next as AssistantLayout })}
            />
          }
        />
        {ours && (
          <SettingsRow
            label={t("Where your text goes")}
            description={t(
              "What the assistant reads for your question goes to our model, hosted by Mistral in the EU. It isn't used for training.",
            )}
          />
        )}
      </SettingsCard>
      {!ours && (
        <SettingsCard title={t("Provider and model")}>
          <SettingsRow
            label={t("Provider")}
            control={
              <Select
                id="assistant-provider"
                aria-label={t("Provider")}
                className={control}
                value={provider?.id ?? ""}
                options={[
                  { value: "", label: t("Off") },
                  ...choosable().map((p) => ({
                    value: p.id as string,
                    label:
                      !p.needsKey && p.id !== "custom"
                        ? `${p.name} ${t("(on this computer)")}`
                        : p.name,
                  })),
                ]}
                onChange={choose}
              />
            }
          />
          {provider?.id === "custom" && (
            <SettingsRow
              label={t("Address")}
              description={t("Up to /v1. Remote servers need https.")}
              control={
                <input
                  id="assistant-url"
                  aria-label={t("Address")}
                  key={`url:${settings.baseUrl}`}
                  className={control}
                  placeholder="https://example.com/v1"
                  defaultValue={settings.baseUrl}
                  onBlur={(event) => {
                    const baseUrl = event.target.value.trim();
                    if (baseUrl !== settings.baseUrl) save({ baseUrl });
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") event.currentTarget.blur();
                  }}
                />
              }
            />
          )}
          {provider && isDesktop && (provider.needsKey || provider.id === "custom") && (
            <SettingsRow
              label={t("API key")}
              control={
                <>
                  <input
                    id="assistant-key"
                    aria-label={t("API key")}
                    key={`key:${provider.id}:${keyKept}`}
                    type="password"
                    autoComplete="off"
                    className={cn(FIELD, "w-40")}
                    placeholder={
                      keyKept
                        ? t("A key is kept")
                        : provider.needsKey
                          ? t("Paste your key")
                          : t("None")
                    }
                    onBlur={(event) => void keepKey(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") event.currentTarget.blur();
                    }}
                  />
                  {keyKept && (
                    <button
                      type="button"
                      className="h-7 flex-none text-xs text-muted-foreground hover:text-foreground"
                      onClick={() => void forgetKey()}
                    >
                      {t("Forget")}
                    </button>
                  )}
                </>
              }
            />
          )}
          {provider && (
            <SettingsRow
              label={t("Model")}
              description={t("Pick one that supports tool calls.")}
              control={
                <div className="flex flex-col items-end gap-1.5">
                  <Select
                    id="assistant-model"
                    aria-label={t("Model")}
                    className={control}
                    value={other ? OTHER : listed ? settings.model : ""}
                    placeholder={t("Choose a model")}
                    options={[
                      ...options.map((m) => ({ value: m, label: m })),
                      { value: OTHER, label: t("Other…") },
                    ]}
                    onChange={(model) => {
                      if (model === OTHER) {
                        setTyping(true);
                        return;
                      }
                      setTyping(false);
                      save({ model });
                    }}
                  />
                  {other && (
                    <input
                      key={`model:${settings.model}`}
                      className={control}
                      aria-label={t("Model name")}
                      placeholder={t("Model name")}
                      autoFocus={typing}
                      defaultValue={listed ? "" : settings.model}
                      onBlur={(event) => {
                        const model = event.target.value.trim();
                        if (model && model !== settings.model) save({ model });
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") event.currentTarget.blur();
                      }}
                    />
                  )}
                </div>
              }
            />
          )}
          {provider && (
            <SettingsRow
              label={
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <button
                    type="button"
                    className={BUTTON}
                    disabled={loaded.state === "loading" || !settings.baseUrl.trim()}
                    onClick={() => void load(settings)}
                  >
                    {loaded.state === "loading" ? (
                      <span className="inline-flex items-center gap-1.5">
                        <Loader2 className="size-3 animate-spin" aria-hidden />
                        {t("Checking…")}
                      </span>
                    ) : (
                      t("Check the connection")
                    )}
                  </button>
                  <span
                    role="status"
                    className={cn(
                      "text-xs font-normal",
                      loaded.state === "error"
                        ? "text-destructive"
                        : "text-muted-foreground",
                    )}
                  >
                    {loaded.state === "ok"
                      ? tn(
                          loaded.models.length,
                          "Connected. {count} model to choose from.",
                          "Connected. {count} models to choose from.",
                        )
                      : loaded.state === "error"
                        ? local
                          ? t("{name} didn't answer. Is it running?", {
                              name: provider.name,
                            })
                          : loaded.message
                        : ""}
                  </span>
                  {provider.keyUrl && (
                    <button
                      type="button"
                      className="text-xs text-tint-foreground underline-offset-2 hover:underline"
                      onClick={() => openExternal(provider.keyUrl!)}
                    >
                      {t("Get a key")}
                    </button>
                  )}
                </span>
              }
              description={
                <>
                  {!isDesktop && !isLocalUrl(settings.baseUrl)
                    ? t(
                        "In the browser, the assistant needs an address on this computer, such as http://localhost:11434/v1.",
                      )
                    : receiver
                      ? t(
                          "The text of the sources the assistant reads goes to {receiver}. Your key is kept in your system's credential store and sent only there.",
                          { receiver },
                        )
                      : t("The model runs on this computer. Nothing leaves it.")}
                  {problem && (
                    <span className="mt-1 block text-destructive" role="alert">
                      {problem}
                    </span>
                  )}
                </>
              }
            />
          )}
        </SettingsCard>
      )}
      <SettingsCard title={t("In this binder")}>
        <SettingsRow
          label={t("Use the assistant in this binder")}
          control={
            <Switch
              checked={binderOn}
              onChange={onBinderOn}
              label={t("Use the assistant in this binder")}
            />
          }
        />
        <SettingsRow
          label={t("Read new sources as they come in")}
          description={t(
            "The assistant reads a new source in the background and proposes notes, properties and highlights.",
          )}
          control={
            <Switch
              checked={settings.auto}
              disabled={!canRun(settings, account)}
              onChange={(auto) => save({ auto })}
              label={t("Read new sources as they come in")}
            />
          }
        />
      </SettingsCard>
      {memory && (
        <MemorySettings
          memory={memory}
          appName="Binder"
          projectName={binderName}
          binder
          onPlans={onPlans}
          select={(props) => (
            <Select
              id={props.id}
              aria-label={props.label}
              className={cn(FIELD, "w-56")}
              value={props.value}
              disabled={props.disabled}
              options={props.options}
              onChange={props.onChange}
            />
          )}
        />
      )}
    </>
  );
}
