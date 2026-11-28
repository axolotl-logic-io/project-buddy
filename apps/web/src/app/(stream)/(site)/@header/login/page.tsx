import type { JSX } from "react";
import { HeaderLinksAt } from "@/components/header-links.tsx";

// Match this route explicitly so the site panel has its own loading boundary.
export default function SignInHeader(): Promise<JSX.Element> {
  return HeaderLinksAt({ path: ["login"] });
}
