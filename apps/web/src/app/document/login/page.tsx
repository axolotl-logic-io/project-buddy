import type { Metadata } from "next";
import type { JSX } from "react";
import LoginPage from "@/app/(stream)/(site)/login/page.tsx";
import { LOGIN_COPY } from "@/ui/copy/login.ts";

export const metadata: Metadata = {
  title: LOGIN_COPY.title,
};
export const instant = true;

export default function CompleteLoginPage(): JSX.Element {
  return <LoginPage />;
}
