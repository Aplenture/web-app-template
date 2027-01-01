import { appConfig } from "../../app.config.ts";
import { loadTexts } from "../core/language.ts";
import { deleteOtherBranches } from "../core/storage.ts";
import type en from "../texts/landing/en.ts";
import {
  type Build,
  type Builds,
  listBuilds,
  loadVersions,
} from "./versions.ts";

const play = find("#play", HTMLAnchorElement);
const openMenu = find("#version", HTMLButtonElement);
const menu = find("#menu", HTMLDialogElement);
const closeMenu = find("#close-menu", HTMLButtonElement);

const loading = loadVersions();
// The texts come first, and until then nobody handles a failure.
loading.catch(() => undefined);
const texts = await loadTexts(
  import.meta.glob<typeof en>("../texts/landing/*.ts", { import: "default" }),
  appConfig.languages,
);

try {
  const versions = await loading;
  showBuilds(listBuilds(versions));
  deleteOtherBranches(appConfig.id, Object.keys(versions.branches)).catch(
    // The visitor can play without it, and the next visit tries again.
    (error: unknown) => console.warn(error),
  );
} catch (error) {
  console.warn(error);
  find("#problem", HTMLElement).textContent = texts.versionsProblem;
}

function showBuilds(builds: Builds): void {
  play.textContent = texts.play;
  play.href = builds.newest.address;
  play.hidden = false;

  openMenu.textContent = builds.newest.version;
  // The number alone does not tell what the button does.
  openMenu.title = texts.versions;
  openMenu.hidden = false;
  find("#menu-title", HTMLElement).textContent = texts.versions;
  closeMenu.textContent = texts.close;
  find("#builds", HTMLElement).append(
    ...createGroup(texts.main, [builds.main]),
    ...createGroup(texts.branches, builds.branches),
    ...createGroup(texts.releases, builds.releases),
  );
  openMenu.addEventListener("click", () => menu.showModal());
  closeMenu.addEventListener("click", () => menu.close());
  // A click next to the content hits the dialog itself.
  menu.addEventListener("click", ({ target }) => {
    if (target === menu) menu.close();
  });
}

function createGroup(title: string, builds: readonly Build[]): HTMLElement[] {
  if (builds.length === 0) return [];
  const heading = document.createElement("h3");
  heading.textContent = title;
  const list = document.createElement("ul");
  list.append(...builds.map(createEntry));
  return [heading, list];
}

function createEntry({ name, version, address }: Build): HTMLElement {
  const link = document.createElement("a");
  link.href = address;
  link.append(name);
  if (version !== name) {
    const detail = document.createElement("small");
    detail.textContent = version;
    link.append(" ", detail);
  }
  const entry = document.createElement("li");
  entry.append(link);
  return entry;
}

function find<Type extends HTMLElement>(
  selector: string,
  type: new () => Type,
): Type {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`${selector} is missing.`);
  return element;
}
