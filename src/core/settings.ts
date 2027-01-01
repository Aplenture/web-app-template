/** Settings of one project. The project owner sets the values in app.config.ts. */
export interface ProjectSettings {
  /** Shown as the heading and the browser tab title. */
  readonly name: string;
  /**
   * Servers the app may contact besides its own website, such as "https://api.example.com".
   * The browser blocks all others.
   */
  readonly servers: readonly string[];
}
