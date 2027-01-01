import { appConfig } from "../../app.config.ts";
import { loadTexts } from "../core/language.ts";
import { openStorage } from "../core/storage.ts";
import type en from "../texts/app/en.ts";
import { Counter } from "./counter.ts";
import { migrations, type StoredData } from "./stored-data.ts";

const count = document.querySelector("#count");
const add = document.querySelector("#add");
const problem = document.querySelector("#problem");

const texts = await loadTexts(
  import.meta.glob<typeof en>("../texts/app/*.ts", { import: "default" }),
  appConfig.languages,
);

function showStorageProblem(error: unknown): undefined {
  console.warn(error);
  if (problem) problem.textContent = texts.storageProblem;
}

// Without storage, for example because the visitor has blocked it, the app still counts.
const storage = await openStorage<StoredData>(appConfig.id, migrations).catch(
  showStorageProblem,
);
const start = await storage?.get("count").catch(showStorageProblem);
const counter = new Counter(start);

function showCount(): void {
  if (count) count.textContent = texts.clicks(counter.value);
}

if (add) add.textContent = texts.add;
add?.addEventListener("click", () => {
  counter.add();
  showCount();
  storage?.set("count", counter.value).catch(showStorageProblem);
});
showCount();
add?.removeAttribute("hidden");
