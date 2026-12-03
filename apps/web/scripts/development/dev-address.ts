import { developmentPortSetting } from "../../../../scripts/node-environment.ts";
import { developmentPort } from "../db/database-names.ts";

// Use the same port in the server command, setup instructions and sign-in links.
function devPort(): string {
  return developmentPortSetting() ?? developmentPort().toString(10);
}

function devOrigin(): string {
  return `http://localhost:${devPort()}`;
}

export { devOrigin, devPort };
