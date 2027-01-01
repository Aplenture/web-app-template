import { appConfig } from "../app.config.ts";
import { productConfig, repository } from "./vite.shared.ts";
import {
  background,
  contentSecurityPolicy,
  exampleVersions,
  templateLicense,
} from "./vite-plugins.ts";

export default productConfig("landing", [
  background(repository, appConfig.background),
  exampleVersions({
    main: "1.10.0+431",
    branches: { "1.10.1-login": "1.10.1+428", "1.10.2-menu": "1.10.2+433" },
    releases: ["1.9.0", "1.10.0"],
  }),
  templateLicense(repository),
  contentSecurityPolicy([]),
]);
