import type { Metadata } from "next";
import type { JSX } from "react";
import { requestSignInLinkAction } from "@/app/login/actions.ts";
import { LinkRequestForm } from "@/app/login/link-request-form.tsx";
import { SignInPanel } from "@/app/login/sign-in-panel.tsx";
import { TextLink } from "@/components/ui/typography.tsx";
import { LOGIN_COPY } from "@/ui/copy/login.ts";

export const metadata: Metadata = {
  title: LOGIN_COPY.title,
};

// The sign-in page, which every page shows to a signed-out visitor: their
// email address alone, for a sign-in link, and a link to the sign-up page.
// The action reads the destination from the submitted address.
export default function LoginPage(): JSX.Element {
  return (
    <SignInPanel intro={LOGIN_COPY.intro}>
      <LinkRequestForm action={requestSignInLinkAction} words={LOGIN_COPY} />
      <p className="text-balance text-center text-muted">
        {LOGIN_COPY.signUpPrompt}{" "}
        <TextLink className="whitespace-nowrap" href="/signup">
          {LOGIN_COPY.signUpLink}
        </TextLink>
      </p>
    </SignInPanel>
  );
}
