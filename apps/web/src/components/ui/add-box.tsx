import type { ComponentProps, JSX, ReactNode } from "react";
import { Icon } from "@/components/ui/icon.tsx";

export function AddBox(props: ComponentProps<"form">): JSX.Element {
  return (
    <form
      {...props}
      className="inset-shadow-add-box flex min-w-0 flex-col rounded-box border border-line bg-field p-3.5 [&>.notice]:mt-2 [&>.notice]:rounded-none [&>.notice]:border-0 [&>.notice]:bg-transparent [&>.notice]:p-0 [&>.notice]:text-muted"
    />
  );
}

export function AddBoxRow({
  icon,
  cadence = false,
  children,
}: {
  readonly icon: ComponentProps<typeof Icon>["name"];
  readonly cadence?: boolean;
  readonly children: ReactNode;
}): JSX.Element {
  let layout = "";
  if (cadence === true) {
    layout =
      "@container max-sm:[&>input]:col-span-2 sm:grid-cols-add-box-cadence";
  }
  return (
    <div
      className={`grid grid-cols-control-row items-center gap-2.5 ${layout}`}
    >
      <Icon className="px-1 text-primary" name={icon} />
      {children}
    </div>
  );
}

export function AddBoxField(props: ComponentProps<"input">): JSX.Element {
  return (
    <input
      {...props}
      className="border-b-(length:--rule-width) min-h-(--target-size) w-full min-w-0 border-line bg-transparent px-1 text-base text-foreground outline-none placeholder:text-muted placeholder:italic focus-visible:border-primary focus-visible:shadow-add-box-field aria-invalid:border-danger sm:text-lg"
    />
  );
}

export function AddBoxHint({
  className = "",
  ...props
}: ComponentProps<"p">): JSX.Element {
  return <p {...props} className={`mt-4 text-sm ${className}`} />;
}
