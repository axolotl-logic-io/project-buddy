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

// The live region stays mounted while empty. Actions sit beside the message
// so a change to a button does not get read as part of the status.
function FormStatus({
  children,
  actions,
  icon = "check",
  announce = true,
  ref,
  tabIndex,
}: {
  readonly children?: ReactNode;
  readonly actions?: ReactNode;
  readonly icon?: ComponentProps<typeof Icon>["name"];
  readonly announce?: boolean;
  readonly ref?: Ref<HTMLDivElement>;
  readonly tabIndex?: number;
}): JSX.Element {
  let role: "status" | undefined;
  if (announce === true) {
    role = "status";
  }
  return (
    <div className="status-box">
      <span className="status-emblem" aria-hidden={true}>
        <Icon name={icon} />
      </span>
      <div className="status-message" role={role} ref={ref} tabIndex={tabIndex}>
        {children}
      </div>
      {actions !== undefined && <div className="status-actions">{actions}</div>}
    </div>
  );
}

export { Alert, FormStatus, Notice };
