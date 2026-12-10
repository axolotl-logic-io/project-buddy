import type { JSX, ReactNode } from "react";
import { FrameCorners } from "@/components/ui/frame-corners.tsx";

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
    <section
      id={id}
      aria-labelledby={headingId}
      className={`panel flex flex-col ${spacing}`}
    >
      <FrameCorners />
      <h2 id={headingId} className="section-heading">
        {heading}
      </h2>
      {children}
    </section>
  );
}

export { SettingsSection };
