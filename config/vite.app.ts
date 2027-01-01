import { appConfig } from "../app.config.ts";
import { productConfig } from "./vite.shared.ts";
import { contentSecurityPolicy, devMode, noIndex } from "./vite-plugins.ts";

export default productConfig("app", [
  noIndex(),
  devMode(),
  contentSecurityPolicy(appConfig.servers),
]);
