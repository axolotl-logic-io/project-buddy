import type { Metadata } from "next";
import type { ComponentProps, JSX } from "react";
import SignInLinkPage from "@/app/(stream)/(site)/login/link/page.tsx";
import { LINK_PAGE_COPY } from "@/ui/copy/login.ts";

export const metadata: Metadata = {
  title: LINK_PAGE_COPY.title,
};

export default function CompleteSignInLinkPage(
  props: ComponentProps<typeof SignInLinkPage>,
): JSX.Element {
  return <SignInLinkPage {...props} />;
}
