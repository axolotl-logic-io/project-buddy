"use client";

import type { Route } from "next";
import Link from "next/link";
import { DropdownMenu } from "radix-ui";
import type { JSX, ReactElement, ReactNode, Ref } from "react";
import { Button } from "@/components/ui/button.tsx";
import { Icon } from "@/components/ui/icon.tsx";

// A row's actions: a ⋯ button, named label, that opens a menu of them,
// under heading when given. triggerRef reaches the button, and
// onCloseAutoFocus may keep focus from returning to it as the menu closes,
// such as when an action opens a dialog. portal renders the menu at the
// end of the page, so a dialog that scrolls its content doesn't clip it.
function ActionsMenu({
  label,
  heading,
  disabled = false,
  triggerRef,
  trigger,
  menuClassName,
  align = "end",
  selection,
  onCloseAutoFocus,
  portal = false,
  children,
}: {
  readonly label: string;
  readonly heading?: string | undefined;
  readonly disabled?: boolean;
  readonly triggerRef?: Ref<HTMLButtonElement>;
  readonly trigger?: ReactElement | undefined;
  readonly menuClassName?: string;
  readonly align?: "start" | "end";
  readonly selection?: string;
  readonly onCloseAutoFocus?: (event: Event) => void;
  readonly portal?: boolean;
  readonly children: ReactNode;
}): JSX.Element {
  let choices = children;
  if (selection !== undefined) {
    choices = (
      <DropdownMenu.RadioGroup value={selection}>
        {children}
      </DropdownMenu.RadioGroup>
    );
  }
  let menu = (
    <DropdownMenu.Content
      className={menuClassName ?? "editable-menu"}
      align={align}
      onCloseAutoFocus={onCloseAutoFocus}
    >
      {heading !== undefined && <MenuHeading>{heading}</MenuHeading>}
      {choices}
    </DropdownMenu.Content>
  );
  if (portal === true) {
    menu = <DropdownMenu.Portal>{menu}</DropdownMenu.Portal>;
  }
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild={true}>
        {trigger ?? (
          <Button
            ref={triggerRef}
            variant="quiet"
            className="editable-more"
            aria-label={label}
            title={label}
            disabled={disabled}
          >
            <Icon name="more" />
          </Button>
        )}
      </DropdownMenu.Trigger>
      {menu}
    </DropdownMenu.Root>
  );
}

// A heading in an actions menu, over the choices after it.
function MenuHeading({
  children,
}: {
  readonly children: ReactNode;
}): JSX.Element {
  return (
    <DropdownMenu.Label className="editable-menu-label">
      {children}
    </DropdownMenu.Label>
  );
}

// One choice in an actions menu, with its icon.
function MenuAction({
  children,
  icon,
  onSelect,
  disabled = false,
  label,
  value,
}: {
  readonly children: ReactNode;
  readonly icon?: Parameters<typeof Icon>[0]["name"];
  readonly onSelect: () => void;
  readonly disabled?: boolean;
  readonly label?: string;
  // A value makes this a radio choice inside a MenuRadioGroup.
  readonly value?: string | undefined;
}): JSX.Element {
  const drawing = icon !== undefined && <Icon name={icon} />;
  if (value !== undefined) {
    return (
      <DropdownMenu.RadioItem
        className="editable-menu-item"
        value={value}
        onSelect={onSelect}
        disabled={disabled}
        aria-label={label}
      >
        <span className="editable-menu-tick" aria-hidden={true}>
          <DropdownMenu.ItemIndicator>
            <Icon name="check" />
          </DropdownMenu.ItemIndicator>
        </span>
        {drawing}
        {children}
      </DropdownMenu.RadioItem>
    );
  }
  return (
    <DropdownMenu.Item
      className="editable-menu-item"
      onSelect={onSelect}
      disabled={disabled}
      aria-label={label}
    >
      {drawing}
      {children}
    </DropdownMenu.Item>
  );
}

function MenuLink({
  children,
  icon,
  href,
  onSelect,
}: {
  readonly children: ReactNode;
  readonly icon: Parameters<typeof Icon>[0]["name"];
  readonly href: Route;
  readonly onSelect?: (() => void) | undefined;
}): JSX.Element {
  return (
    <DropdownMenu.Item
      asChild={true}
      className="editable-menu-item"
      onSelect={onSelect}
    >
      <Link href={href}>
        <Icon name={icon} />
        {children}
      </Link>
    </DropdownMenu.Item>
  );
}

function MenuSeparator(): JSX.Element {
  return <DropdownMenu.Separator className="editable-menu-rule" />;
}

export { ActionsMenu, MenuAction, MenuHeading, MenuLink, MenuSeparator };
