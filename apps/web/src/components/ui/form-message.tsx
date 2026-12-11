import type { ComponentProps, JSX, ReactNode, Ref } from "react";
import { Icon } from "@/components/ui/icon.tsx";

// What went wrong, such as with a form, one of its fields or a rite's reply.
// It is an alert, so a screen reader reads it as soon as it appears. A field
// names it by id in aria-describedby (see field.tsx) and keeps it inline.
// Page errors use the shared notice box, with an icon as well as error text.
function Alert({
  id,
  boxed,
  children,
}: {
  readonly id?: string;
  readonly boxed?: boolean;
  readonly children: ReactNode;
}): JSX.Element {
  let look = "notice error-text";
  if (id !== undefined && boxed !== true) {
    look = "error-text";
  }
  return (
    <p className={`${look} icon-line`} id={id} role="alert">
      <Icon name="alert" />
      <span>{children}</span>
    </p>
  );
}

// Page state is static by default. Callers opt into an announcement only for
// feedback, and can retain focus when the control that submitted it disappears.
function Notice({
  children,
  leading,
  role,
  ref,
  tabIndex,
}: {
  readonly children?: ReactNode;
  readonly leading?: ReactNode;
  readonly role?: "alert";
  readonly ref?: Ref<HTMLParagraphElement>;
  readonly tabIndex?: number;
}): JSX.Element {
  let content = children;
  let look = "notice";
  if (leading !== undefined) {
    look = "notice flex items-center gap-3";
    content = (
      <>
        {leading}
        <span className="min-w-0">{children}</span>
      </>
    );
  }
  return (
    <p className={look} role={role} ref={ref} tabIndex={tabIndex}>
      {content}
    </p>
  );
}

const STATUS_SURFACE =
  "rounded-control border border-line bg-[color-mix(in_oklab,var(--surface)_78%,var(--action-paper))] text-foreground";
const STATUS_EMBLEM =
  "size-6 bg-[color-mix(in_oklab,var(--surface)_86%,var(--primary))]";
const BOXED_STATUS_LAYOUT = `${STATUS_SURFACE} flex-nowrap gap-x-2.5 has-[>.status-actions:not(:empty)]:flex-wrap px-3 text-sm`;
const BOXED_STATUS = {
  emblem: `grid ${STATUS_EMBLEM}`,
  message: "flex-[1_1_8rem]",
  actions: "",
};

const STATUS_LAYOUTS = {
  boxed: {
    ...BOXED_STATUS,
    box: `${BOXED_STATUS_LAYOUT} py-2`,
  },
  compact: {
    ...BOXED_STATUS,
    box: `${BOXED_STATUS_LAYOUT} py-1`,
  },
  inline: {
    box: "max-w-full flex-nowrap gap-x-2 text-muted text-sm",
    emblem: "grid",
    message: "flex-auto",
    actions: "shrink-0",
  },
  banner: {
    box: `${STATUS_SURFACE} flex-nowrap gap-x-1 px-2 py-2 text-xs shadow-raised sm:gap-x-2 sm:px-3 sm:text-sm`,
    emblem: `${STATUS_EMBLEM} hidden sm:grid`,
    message: "flex flex-[1_1_8rem] flex-wrap items-center gap-1 sm:gap-x-2",
    actions: "",
  },
} as const;

// The live region stays mounted while empty. Actions sit beside the message
// so a change to a button does not get read as part of the status.
function FormStatus({
  children,
  actions,
  icon = "check",
  announce = true,
  layout = "boxed",
  ref,
  tabIndex,
}: {
  readonly children?: ReactNode;
  readonly actions?: ReactNode;
  readonly icon?: ComponentProps<typeof Icon>["name"];
  readonly announce?: boolean;
  readonly layout?: keyof typeof STATUS_LAYOUTS;
  readonly ref?: Ref<HTMLDivElement>;
  readonly tabIndex?: number;
}): JSX.Element {
  let role: "status" | undefined;
  if (announce === true) {
    role = "status";
  }
  const appearance = STATUS_LAYOUTS[layout];
  return (
    <div
      className={`status-box not-has-[>.status-message:not(:empty),>.status-actions:not(:empty)]:sr-only flex min-w-0 items-center gap-y-1 ${appearance.box}`}
    >
      <span
        className={`status-emblem shrink-0 place-items-center rounded-full text-primary ${appearance.emblem}`}
        aria-hidden={true}
      >
        <Icon name={icon} />
      </span>
      <div
        className={`status-message wrap-anywhere min-w-0 ${appearance.message}`}
        role={role}
        ref={ref}
        tabIndex={tabIndex}
      >
        {children}
      </div>
      {actions !== undefined && (
        <div
          className={`status-actions ms-auto flex min-w-0 max-w-full flex-wrap items-center gap-2 empty:hidden ${appearance.actions}`}
        >
          {actions}
        </div>
      )}
    </div>
  );
}

export { Alert, FormStatus, Notice };
