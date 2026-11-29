import type { JSX } from "react";
import { HeaderLinksAt } from "@/components/header-links.tsx";

export default function SignInLinkHeader(): Promise<JSX.Element> {
  return HeaderLinksAt({ path: ["login", "link"] });
}
