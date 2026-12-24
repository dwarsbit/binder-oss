import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) =>
  readFileSync(new URL(`../../src-tauri/${path}`, import.meta.url), "utf8");

describe("the app's content security policy", () => {
  it("lets the window reach the account's server and its live connection", () => {
    // The account's code is a workspace package; Cargo.toml says where, in the mirror too.
    const crate = /scholarkit-tauri = \{ path = "([^"]+)"/.exec(read("Cargo.toml"))![1];
    const server = /DEFAULT_SERVER: &str = "([^"]+)"/.exec(
      read(`${crate}/src/account.rs`),
    )![1];
    const config = JSON.parse(read("tauri.conf.json")) as {
      app: { security: { csp: Record<string, string> } };
    };
    const allowed = config.app.security.csp["connect-src"].split(" ");
    expect(allowed).toContain(server);
    // The phone app opens a binder over this one (components/Mobile.tsx).
    expect(allowed).toContain(server.replace(/^http/, "ws"));
  });
});
