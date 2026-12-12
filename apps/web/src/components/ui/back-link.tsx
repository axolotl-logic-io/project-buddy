import Link from "next/link";
import type { ComponentPropsWithRef, JSX } from "react";
import { Icon } from "@/components/ui/icon.tsx";

function BackLink({
  children,
  className = "",
  ...props
}: Omit<ComponentPropsWithRef<typeof Link>, "children"> & {
  readonly children: string;
}): JSX.Element {
  return (
    <Link
      {...props}
      className={`-ms-2.5 -mt-2.5 mb-1 inline-flex min-h-(--target-size) max-w-full items-center gap-1 self-start rounded-action px-2.5 text-muted no-underline underline-offset-4 hover:text-foreground hover:underline ${className}`}
    >
      <Icon name="chevron-left" className="size-4" line="glyph" />
      <span className="wrap-anywhere min-w-0">{children}</span>
    </Link>
  );
}

export { BackLink };
