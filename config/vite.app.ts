import { appConfig } from "../app.config.ts";
import { productConfig, repository } from "./vite.shared.ts";
import { contentSecurityPolicy, devMode, noIndex } from "./vite-plugins.ts";

export default productConfig("app", [
  noIndex(),
  devMode(repository),
  contentSecurityPolicy(appConfig.servers),
]);
