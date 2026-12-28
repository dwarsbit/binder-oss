import type { Lookup } from "./Search";
import { t } from "@scholarkit/i18n";

/** Looks names up on our server, which asks PubChem where it has to. */
export function askLookup(
  send: typeof fetch = (...given) => fetch(...given),
  at = "",
): Lookup {
  async function ask<Answer>(path: string, body?: object): Promise<Answer> {
    let response: Response;
    try {
      response = await send(`${at}/api/lookup/${path}`, {
        credentials: "include",
        ...(body && {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
      });
    } catch {
      throw new Error(t("Names can’t be looked up without a connection."));
    }
    if (response.status === 401) throw new Error(t("Sign in to look up more names."));
    if (response.status === 429)
      throw new Error(t("Too many names at once. Wait a moment."));
    if (!response.ok)
      throw new Error(t("Names can’t be looked up right now. Try again later."));
    return response.json() as Promise<Answer>;
  }
  return {
    byName: async (name) =>
      (
        await ask<{ molecule: Awaited<ReturnType<Lookup["byName"]>> }>(
          `molecule?${new URLSearchParams({ name })}`,
        )
      ).molecule,
    namesOf: async (smiles) =>
      (
        await ask<{ names: Awaited<ReturnType<NonNullable<Lookup["namesOf"]>>> }>(
          "molecule-names",
          { smiles },
        )
      ).names,
  };
}
