import { plural } from "../../core/language.ts";
import type en from "./en.ts";

const texts: typeof en = {
  add: "Eins hinzufügen",
  clicks: plural("de", { one: "# Klick", other: "# Klicks" }),
};

export default texts;
