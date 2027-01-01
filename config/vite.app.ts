import { appConfig } from "../app.config.ts";
import { productConfig } from "./vite.shared.ts";
import { contentSecurityPolicy, noIndex } from "./vite-plugins.ts";

export default productConfig("app", [
  noIndex(),
  contentSecurityPolicy(appConfig.servers),
]);
