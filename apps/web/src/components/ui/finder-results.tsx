import Link from "next/link";
import type { ComponentProps, JSX, ReactNode } from "react";

function FinderResultTitle({
  children,
}: {
  readonly children: ReactNode;
}): JSX.Element {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2.25 gap-y-1">
      {children}
    </div>
  );
}

function FinderEmpty({
  children,
}: {
  readonly children: ReactNode;
}): JSX.Element {
  return <p className="px-2 py-6 text-center text-muted text-sm">{children}</p>;
}

function FinderRow({
  compact = false,
  children,
}: {
  readonly compact?: boolean;
  readonly children: ReactNode;
}): JSX.Element {
  let layout = "grid-cols-finder-row gap-x-3.5 gap-y-2 border-line/40 py-2.75";
  if (compact === true) {
    layout = "grid-cols-control-row gap-3 border-line/35 py-2.25";
  }
  return (
    <li
      className={`relative grid min-w-0 items-center border-b px-2 last:border-b-0 hover:bg-field/70 has-[a:focus-visible]:bg-field/70 ${layout}`}
    >
      {children}
    </li>
  );
}

function FinderLink({
  compact = false,
  ...props
}: ComponentProps<typeof Link> & { readonly compact?: boolean }): JSX.Element {
  let size = "inline-flex items-center text-finder-name";
  if (compact === true) {
    size = "inline-block text-finder-name-compact";
  }
  return (
    <Link
      {...props}
      className={`wrap-anywhere min-h-(--target-size) min-w-(--target-size) max-w-full content-center font-heading font-semibold leading-snug after:absolute after:inset-0 hover:text-primary focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-focus focus-visible:after:outline-offset-(--focus-offset) ${size}`}
      data-finder-link=""
    />
  );
}

function FinderMeta({
  children,
}: {
  readonly children: ReactNode;
}): JSX.Element {
  return <p className="text-finder-meta text-muted">{children}</p>;
}

function FinderTag({
  children,
}: {
  readonly children: ReactNode;
}): JSX.Element {
  return (
    <span className="inline-flex items-center gap-1 rounded-control border border-line px-1.5 text-muted text-xs leading-4.5">
      {children}
    </span>
  );
}

export {
  FinderEmpty,
  FinderLink,
  FinderMeta,
  FinderResultTitle,
  FinderRow,
  FinderTag,
};
