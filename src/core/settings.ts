import type { Languages } from "./language.ts";

/** Settings of one project. The project owner sets the values in app.config.ts. */
export interface ProjectSettings {
  /** Shown as the heading and the browser tab title. */
  readonly name: string;
  /**
   * Separates the stored data of several apps on one website. It may contain small letters, digits
   * and hyphens. Never change it after the first release, or visitors lose their data.
   */
  readonly id: string;
  /** English has to be first. Every language needs its own file in each folder of src/texts/. */
  readonly languages: Languages;
  /**
   * Servers the app may contact besides its own website, such as "https://api.example.com".
   * The browser blocks all others.
   */
  readonly servers: readonly string[];
}
