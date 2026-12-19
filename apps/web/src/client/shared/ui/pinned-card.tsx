"use client";

import type { Route } from "next";
import Link from "next/link";
import { type JSX, type ReactNode, type Ref, useCallback, useId } from "react";
import { Button } from "@/client/shared/ui/button.tsx";
import { ReorderHandle, TilePlacement } from "@/client/shared/ui/placement.tsx";
import type { Passage } from "@/shared/contracts/passages/passage.ts";
import { GRIMOIRE_OVERVIEW_COPY } from "@/shared/presentation/copy/grimoire-overview.ts";
import type { PinChanger } from "@/shared/presentation/passages/passage-summary.ts";
import { Card } from "@/shared/presentation/ui/card.tsx";
import { Icon } from "@/shared/presentation/ui/icon.tsx";

interface FolioPinProps<Id extends string> {
  readonly id: Id;
  readonly name: string;
  readonly pinned: boolean;
  readonly place: string;
  readonly onPin: (id: Id, pinned: boolean) => void;
}

function FolioPin<Id extends string>({
  id,
  name,
  pinned,
  place,
  onPin,
}: FolioPinProps<Id>): JSX.Element {
  const toggle = useCallback((): void => {
    onPin(id, !pinned);
  }, [id, onPin, pinned]);
  let label = GRIMOIRE_OVERVIEW_COPY.pin(name);
  let icon: "pin" | "pinned" = "pin";
  if (pinned) {
    label = GRIMOIRE_OVERVIEW_COPY.unpin(name);
    icon = "pinned";
  }
  return (
    <Button
      variant="icon"
      size="sm"
      label={label}
      data-selected={pinned}
      data-pin-toggle={id}
      data-place={place}
      data-pinned={pinned}
      onClick={toggle}
    >
      <Icon name={icon} />
    </Button>
  );
}

const TITLE = "inline-flex min-h-target items-center";

function PinnedCard<Id extends string>({
  id,
  name,
  place,
  onPin,
  href,
  heading: Heading,
  leading,
  details,
  className = "",
  ref,
  children,
}: Omit<FolioPinProps<Id>, "pinned"> & {
  // The name links to href, when the card's subject has a page of its own.
  readonly href?: Route | undefined;
  readonly heading: "h3" | "h4";
  readonly leading: ReactNode;
  readonly details?: ReactNode;
  readonly className?: string;
  readonly ref?: Ref<HTMLElement> | undefined;
  readonly children: ReactNode;
}): JSX.Element {
  const headingId = useId();
  let title = <span className={TITLE}>{name}</span>;
  if (href !== undefined) {
    title = (
      <Link href={href} className={`${TITLE} hover:underline`}>
        {name}
      </Link>
    );
  }
  return (
    <Card
      aria-labelledby={headingId}
      className={`flex min-w-0 flex-col p-0 group-data-[tile-selected=true]/pinned-tile:border-primary ${className}`}
      ref={ref}
    >
      <div className="pinned-head flex flex-wrap items-center gap-x-1 border-line/50 border-b px-1.5 py-1">
        <ReorderHandle id={id} text={name} />
        {leading}
        <Heading
          id={headingId}
          className="wrap-anywhere min-w-0 flex-1 ps-1 font-heading font-semibold text-base leading-snug"
        >
          {title}
        </Heading>
        {details}
        <FolioPin
          id={id}
          name={name}
          pinned={true}
          place={place}
          onPin={onPin}
        />
      </div>
      <TilePlacement id={id} />
      {children}
    </Card>
  );
}

function PinnedPassageCard({
  list,
  href,
  size,
  onPin,
  ref,
  children,
}: {
  readonly list: Passage;
  readonly href: Route;
  readonly size: string;
  readonly onPin: PinChanger;
  readonly ref?: Ref<HTMLElement>;
  readonly children: ReactNode;
}): JSX.Element {
  return (
    <PinnedCard
      id={list.id}
      name={list.name}
      place="pinned"
      onPin={onPin}
      href={href}
      heading="h3"
      leading={
        <Icon name={`list-${list.type}`} className="shrink-0 text-primary" />
      }
      details={
        <span className="whitespace-nowrap text-muted text-sm">{size}</span>
      }
      ref={ref}
    >
      <div className="px-3 pb-1">{children}</div>
    </PinnedCard>
  );
}

export { FolioPin, PinnedCard, PinnedPassageCard };
