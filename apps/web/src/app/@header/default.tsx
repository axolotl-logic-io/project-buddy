import type { JSX } from "react";
import { SignedInHeader } from "@/components/signed-in-header.tsx";

export default function DefaultHeader(): Promise<JSX.Element> {
  return SignedInHeader();
}
