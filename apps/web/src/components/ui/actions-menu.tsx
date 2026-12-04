"use client";

import type { Route } from "next";
import Link from "next/link";
import { DropdownMenu } from "radix-ui";
import type { JSX, ReactNode, Ref } from "react";
import { Button } from "@/components/ui/button.tsx";
import { Icon } from "@/components/ui/icon.tsx";

// A row's actions: a ⋯ button, named label, that opens a menu of them,
// under heading when given. triggerRef reaches the button, and
// onCloseAutoFocus may keep focus from returning to it as the menu closes,
// such as when an action opens a dialog.
function ActionsMenu({
  label,
  heading,
  disabled = false,
  triggerRef,
  onCloseAutoFocus,
  children,
}: {
  readonly label: string;
  readonly heading?: string | undefined;
  readonly disabled?: boolean;
  readonly triggerRef?: Ref<HTMLButtonElement>;
  readonly onCloseAutoFocus?: (event: Event) => void;
  readonly children: ReactNode;
}): JSX.Element {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild={true}>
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
      </DropdownMenu.Trigger>
      <DropdownMenu.Content
        className="editable-menu"
        align="end"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        {heading !== undefined && <MenuHeading>{heading}</MenuHeading>}
        {children}
      </DropdownMenu.Content>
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
}: {
  readonly children: ReactNode;
  readonly icon: Parameters<typeof Icon>[0]["name"];
  readonly onSelect: () => void;
  readonly disabled?: boolean;
  readonly label?: string;
}): JSX.Element {
  return (
    <DropdownMenu.Item
      className="editable-menu-item"
      onSelect={onSelect}
      disabled={disabled}
      aria-label={label}
    >
      <Icon name={icon} />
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

export { ActionsMenu, MenuAction, MenuHeading, MenuLink };
