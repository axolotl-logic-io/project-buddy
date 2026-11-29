import type { Metadata } from "next";
import type { JSX } from "react";
import HomePage from "@/app/(stream)/(site)/(workspace)/page.tsx";
import { HOME_COPY } from "@/ui/copy/home.ts";

export const metadata: Metadata = { title: HOME_COPY.title };
export const instant = true;

export default function CompleteHomePage(): JSX.Element {
  return <HomePage />;
}
