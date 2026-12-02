import process from "node:process";
import { developmentPort } from "../db/database-names.ts";

// Use the same port in the server command, setup instructions and sign-in links.
function devPort(): string {
  const { PORT } = process.env;
  if (PORT === undefined || PORT === "") {
    return String(developmentPort());
  }
  return PORT;
}

function devOrigin(): string {
  return `http://localhost:${devPort()}`;
}

export { devOrigin, devPort };
