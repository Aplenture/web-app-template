/** The languages of a project. English always exists, because it is the fallback. */
export type Languages = readonly ["en", ...string[]];

type TextFiles<Texts> = Record<string, () => Promise<Texts>>;
type PluralForms = Partial<Record<Intl.LDMLPluralRule, string>> & {
  other: string;
};

/**
 * Loads the texts in the language of the visitor, and no other language. The files come from
 * import.meta.glob, so a new language needs no change in the code.
 */
export async function loadTexts<Texts>(
  files: TextFiles<Texts>,
  languages: Languages,
): Promise<Texts> {
  const language = chooseLanguage(navigator.languages, languages);
  const load = Object.entries(files).find(([file]) =>
    file.endsWith(`/${language}.ts`),
  )?.[1];
  if (!load) throw new Error(`The text file ${language}.ts is missing.`);
  const texts = await load();
  document.documentElement.lang = language;
  return texts;
}

/** Takes the first wish that is available. German for Austria also finds German. */
export function chooseLanguage(
  wishes: readonly string[],
  languages: Languages,
): string {
  for (const wish of wishes) {
    const found =
      languages.find(
        (language) => language.toLowerCase() === wish.toLowerCase(),
      ) ??
      languages.find(
        (language) => baseLanguage(language) === baseLanguage(wish),
      );
    if (found !== undefined) return found;
  }
  return "en";
}

function baseLanguage(language: string): string {
  return language.toLowerCase().replace(/-.*$/u, "");
}

/**
 * Creates a text that depends on a number. "#" stands for the number. The browser knows which forms
 * a language has: plural("en", { one: "# click", other: "# clicks" })
 */
export function plural(
  language: string,
  forms: PluralForms,
): (count: number) => string {
  const rules = new Intl.PluralRules(language);
  const numbers = new Intl.NumberFormat(language);
  return (count) =>
    (forms[rules.select(count)] ?? forms.other).replaceAll("#", () =>
      numbers.format(count),
    );
}
