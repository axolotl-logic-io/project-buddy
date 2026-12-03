// `mise run sign-in-link [EMAIL]`: prints a sign-in link to the development
// site for EMAIL, or the developer account, making the account if it's
// missing. The task migrates this branch's development database first.

import process from "node:process";
import { processSetting } from "../../../scripts/node-environment.ts";
import { localDatabase } from "./db/database-names.ts";
import { devOrigin } from "./development/dev-address.ts";
import { createSignInLink } from "./development/sign-in-link.ts";
import { linkEmail } from "./development/sign-in-link-token.ts";
import { reportFailure } from "./development/steps.ts";

async function signInLink(address?: string): Promise<URL> {
  const email = linkEmail(address);
  const projectBuddyUrl = processSetting("projectBuddyUrl") ?? devOrigin();
  return await createSignInLink(
    localDatabase("dev").url,
    projectBuddyUrl,
    email,
  );
}

const args = process.argv.slice(2);
if (args.length > 1) {
  reportFailure(new Error("Usage: mise run sign-in-link [EMAIL]"));
} else {
  await signInLink(args[0])
    .then((link) => {
      console.log(link.href);
    })
    .catch(reportFailure);
}
