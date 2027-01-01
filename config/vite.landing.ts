import { productConfig, repository } from "./vite.shared.ts";
import { contentSecurityPolicy, templateLicense } from "./vite-plugins.ts";

export default productConfig("landing", [
  templateLicense(repository),
  contentSecurityPolicy([]),
]);
