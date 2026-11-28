import type { Metadata } from "next";
import Link from "next/link";
import type { JSX } from "react";
import { requestSignInLinkAction } from "@/app/(stream)/(site)/login/actions.ts";
import { LinkRequestForm } from "@/app/(stream)/(site)/login/link-request-form.tsx";
import { SignInPanel } from "@/app/(stream)/(site)/login/sign-in-panel.tsx";
import { FIRST_FRAME_CONTENT_ID } from "@/app/first-frame.ts";
import { LOGIN_COPY } from "@/ui/copy/login.ts";

export const metadata: Metadata = {
  title: LOGIN_COPY.title,
};

// A navigation here shows the page at once, from its App Shell.
export const instant = true;

// The sign-in page, which every page shows to a signed-out visitor: their
// email address alone, for a sign-in link, and a link to the sign-up page.
// The form works from any sign-in address. The action reads the destination
// from the submitted address so the form can be part of the App Shell.
export default function LoginPage(): JSX.Element {
  return (
    <SignInPanel intro={LOGIN_COPY.intro}>
      <LinkRequestForm action={requestSignInLinkAction} words={LOGIN_COPY} />
      <p
        className="text-balance text-center text-muted"
        id={FIRST_FRAME_CONTENT_ID}
      >
        {LOGIN_COPY.signUpPrompt}{" "}
        <Link className="whitespace-nowrap text-link" href="/signup">
          {LOGIN_COPY.signUpLink}
        </Link>
      </p>
    </SignInPanel>
  );
}
