/**
 * Makes main and branches start with ?dev, even from a bookmark without it. The build of the app adds
 * this file to the page, before the code of the app (config/vite-plugins.ts).
 */
import { withDevMode } from "./build.ts";

const address = withDevMode(location.href);
if (address !== location.href) history.replaceState(history.state, "", address);
