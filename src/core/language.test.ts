import { readdirSync } from "node:fs";
import { afterEach, expect, test, vi } from "vitest";
import { appConfig } from "../../app.config.ts";
import { chooseLanguage, loadTexts, plural } from "./language.ts";

afterEach(() => vi.unstubAllGlobals());

test.each([
  [["de"], "de"],
  [["de-AT", "en"], "de"],
  [["fr", "de"], "de"],
  [["PT-br"], "pt-BR"],
  [["pt-PT"], "pt-BR"],
  [["fr"], "en"],
  [[], "en"],
])("for the wishes %j it chooses %s", (wishes, expected) => {
  expect(chooseLanguage(wishes, ["en", "de", "pt-BR"])).toBe(expected);
});

test("loads only the texts of the visitor's language", async () => {
  const page = { documentElement: { lang: "en" } };
  vi.stubGlobal("navigator", { languages: ["de"] });
  vi.stubGlobal("document", page);
  const en = vi.fn(async () => "English");
  const files = { "../en.ts": en, "../de.ts": async () => "German" };

  await expect(loadTexts(files, ["en", "de"])).resolves.toBe("German");
  expect(page.documentElement.lang).toBe("de");
  expect(en).not.toHaveBeenCalled();
});

test("names a missing text file", async () => {
  vi.stubGlobal("navigator", { languages: ["de"] });

  await expect(loadTexts({}, ["en", "de"])).rejects.toThrow("de.ts is missing");
});

test("uses the plural form and the number format of the language", () => {
  const clicks = plural("de", { one: "# Klick", other: "# Klicks" });

  expect([0, 1, 1234].map(clicks)).toEqual([
    "0 Klicks",
    "1 Klick",
    "1.234 Klicks",
  ]);
});

test("every folder of src/texts has one file per language in app.config.ts", () => {
  const files = appConfig.languages.map((language) => `${language}.ts`);

  for (const folder of readdirSync("src/texts")) {
    expect(readdirSync(`src/texts/${folder}`).toSorted(), folder).toEqual(
      files.toSorted(),
    );
  }
});
