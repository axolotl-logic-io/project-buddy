import type { JSX } from "react";
import { HeaderLinksAt } from "@/components/header-links.tsx";

export default function CreditsHeader(): Promise<JSX.Element> {
  return HeaderLinksAt({ path: ["credits"] });
}
