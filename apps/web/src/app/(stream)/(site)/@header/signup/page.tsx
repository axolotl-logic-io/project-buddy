import type { JSX } from "react";
import { HeaderLinksAt } from "@/components/header-links.tsx";

export default function SignUpHeader(): Promise<JSX.Element> {
  return HeaderLinksAt({ path: ["signup"] });
}
