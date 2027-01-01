import { productConfig } from "./vite.shared.ts";
import { noIndex } from "./vite-plugins.ts";

export default productConfig("app", [noIndex()]);
