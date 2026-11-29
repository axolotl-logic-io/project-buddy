import type { Metadata } from "next";
import type { JSX } from "react";
import SignUpPage from "@/app/(stream)/(site)/signup/page.tsx";
import { SIGNUP_COPY } from "@/ui/copy/signup.ts";

export const metadata: Metadata = {
  title: SIGNUP_COPY.title,
};
export const instant = true;

export default function CompleteSignUpPage(): JSX.Element {
  return <SignUpPage />;
}
