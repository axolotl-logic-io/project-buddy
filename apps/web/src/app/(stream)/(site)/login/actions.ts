"use server";

import { headers } from "next/headers";
import {
  answerLinkRequest,
  EMAIL_FIELD,
  typedEmail,
} from "@/app/(stream)/(site)/login/link-request.ts";
import type { LinkRequestState } from "@/app/(stream)/(site)/login/link-request-state.ts";
import { PAGE_ADDRESS_HEADER } from "@/page-delivery.ts";
import {
  localPath,
  SIGN_IN_DESTINATION_PARAMETER,
  SIGN_IN_PATH,
} from "@/routes.ts";
import { LOGIN_COPY } from "@/ui/copy/login.ts";

// The proxy carries the browser's address through the complete-page rewrite.
// The action can also run on Sign up, where the form has no destination.
function signInDestination(
  requestHeaders: Pick<Headers, "get">,
): string | undefined {
  const address = requestHeaders.get(PAGE_ADDRESS_HEADER);
  if (address === null) {
    return;
  }
  const url = URL.parse(address, "https://site.invalid");
  if (url?.pathname !== SIGN_IN_PATH) {
    return;
  }
  const [destination, duplicate] = url.searchParams.getAll(
    SIGN_IN_DESTINATION_PARAMETER,
  );
  if (duplicate !== undefined) {
    return;
  }
  return localPath(destination);
}

// Emails a sign-in link to the address's account, if it has one and is
// within the rate limits, and answers "check your email" either way, so the
// answer reveals neither. Or says the address is not one, or why the
// request couldn't be taken. A local path the sign-in address carries as its
// destination is where the emailed link leads once continued.
export async function requestSignInLinkAction(
  _state: LinkRequestState,
  formData: FormData,
): Promise<LinkRequestState> {
  const typed = typedEmail(formData);
  const email = EMAIL_FIELD.safeParse(typed);
  if (!email.success) {
    return {
      kind: "invalid",
      field: "email",
      message: LOGIN_COPY.needsEmail,
      email: typed,
    };
  }
  const requestHeaders = await headers();
  return answerLinkRequest(
    {
      email: email.data,
      requestHeaders,
      destination: signInDestination(requestHeaders),
    },
    LOGIN_COPY.checkEmail,
  );
}
