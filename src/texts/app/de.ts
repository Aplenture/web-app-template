import { plural } from "../../core/language.ts";
import type en from "./en.ts";

const texts: typeof en = {
  add: "Eins hinzufügen",
  clicks: plural("de", { one: "# Klick", other: "# Klicks" }),
  storageProblem:
    "Deine Klicks können nicht gespeichert werden. Schließe andere Tabs mit dieser App und lade die Seite neu.",
};

export default texts;
