import type { JSX, ReactNode } from "react";
import { Panel } from "@/components/ui/panel.tsx";
import { Heading } from "@/components/ui/typography.tsx";

function SettingsSection({
  id,
  heading,
  spacing = "gap-3",
  children,
}: {
  readonly id: string;
  readonly heading: string;
  readonly spacing?: "gap-3" | "gap-4";
  readonly children: ReactNode;
}): JSX.Element {
  const headingId = `${id}-heading`;
  return (
    <Panel
      as="section"
      id={id}
      aria-labelledby={headingId}
      className={`flex flex-col ${spacing}`}
    >
      <Heading id={headingId}>{heading}</Heading>
      {children}
    </Panel>
  );
}

export { SettingsSection };
