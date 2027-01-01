import { appConfig } from "../../app.config.ts";
import { loadTexts } from "../core/language.ts";
import { openStorage } from "../core/storage.ts";
import type en from "../texts/app/en.ts";
import { Counter } from "./counter.ts";
import { migrations, type StoredData } from "./stored-data.ts";

const [texts, storage] = await Promise.all([
  loadTexts(
    import.meta.glob<typeof en>("../texts/app/*.ts", { import: "default" }),
    appConfig.languages,
  ),
  openStorage<StoredData>(appConfig.id, migrations),
]);
const counter = new Counter(await storage.get("count"));
const count = document.querySelector("#count");
const add = document.querySelector("#add");

function showCount(): void {
  if (count) count.textContent = texts.clicks(counter.value);
}

if (add) add.textContent = texts.add;
add?.addEventListener("click", () => {
  void storage.set("count", counter.add());
  showCount();
});
showCount();
document.querySelector("main")?.removeAttribute("hidden");
