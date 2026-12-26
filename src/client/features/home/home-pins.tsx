"use client";

import { useTranslations } from "next-intl";
import { type JSX, useId } from "react";
import { changeHomePinAction } from "@/actions/features/home/home-pin-actions.ts";
import { CardBody } from "@/client/base/card.tsx";
import { FolioSection } from "@/client/base/folio-section.tsx";
import { Icon } from "@/client/base/icon.tsx";
import { SectionHead } from "@/client/base/section-head.tsx";
import type { HomeWidgetView } from "@/client/features/home/home-widget-view.ts";
import { PinTable } from "@/client/features/pins/pin-table.tsx";
import { PinnedCard } from "@/client/features/pins/pinned-card.tsx";
import { PinnedSection } from "@/client/features/pins/pinned-section.tsx";
import { usePinSaver } from "@/client/features/pins/use-pin-saver.ts";
import { STREAKS_ID } from "@/client/features/streaks/streaks-id.ts";
import {
  HOME_WIDGET,
  type HomePin,
  type HomeWidget,
} from "@/domain/features/home/home-pins.ts";
import {
  pinRows,
  withPinChange,
} from "@/shared/features/passages/passage-pin-layout.ts";

const PLACE = "home-table";
const RECURRING: HomeWidget = "recurring";
const FIGHT: HomeWidget = "fight";

const ICONS: Readonly<
  Record<HomeWidget, "heart" | "list-task" | "repeat" | "swords">
> = {
  vitals: "heart",
  fight: "swords",
  recurring: "repeat",
  inbox: "list-task",
};

function HomePins({
  savedPins,
  widgets,
}: {
  readonly savedPins: readonly HomePin[];
  readonly widgets: Readonly<Record<HomeWidget, HomeWidgetView>>;
}): JSX.Element {
  const t = useTranslations();
  const { pins, pin, move } = usePinSaver({
    saved: savedPins,
    reduce: withPinChange<HomeWidget>,
    write: changeHomePinAction,
    place: PLACE,
    failed: t("home.pinFailed"),
  });
  const tableHeadingId = useId();
  const isRecurringPinned = pins.some(({ id }) => id === RECURRING);
  return (
    <>
      <PinnedSection
        title={t("home.pinned")}
        empty={t("home.noPins", {
          button: t("grimoireOverview.pinAction"),
          list: t("home.all"),
        })}
        onMove={move}
        tiles={pinRows(pins).flatMap((row) =>
          row.map((id) => {
            const name = t(`home.widgets.${id}.name`);
            const { body, detail } = widgets[id];
            return {
              id,
              label: name,
              paired: row.length === 2,
              card: (
                <PinnedCard
                  id={id}
                  name={name}
                  place="home-pinned"
                  onPin={pin}
                  as="h3"
                  leading={
                    <span id={id === RECURRING ? STREAKS_ID : undefined}>
                      <Icon name={ICONS[id]} tone="primary" />
                    </span>
                  }
                  details={
                    <span className="min-w-0 text-sm text-muted">{detail}</span>
                  }
                >
                  {id === FIGHT ? body : <CardBody>{body}</CardBody>}
                </PinnedCard>
              ),
            };
          }),
        )}
      />
      <FolioSection aria-labelledby={tableHeadingId}>
        <SectionHead id={tableHeadingId} title={t("home.all")} />
        <PinTable
          labelledBy={tableHeadingId}
          place={PLACE}
          pinned={new Set(pins.map(({ id }) => id))}
          onPin={pin}
          rows={HOME_WIDGET.options.map((id) => ({
            id,
            name: t(`home.widgets.${id}.name`),
            glyph: (
              <span
                id={
                  id === RECURRING && !isRecurringPinned
                    ? STREAKS_ID
                    : undefined
                }
              >
                <Icon name={ICONS[id]} />
              </span>
            ),
            type: t(`home.widgets.${id}.type`),
            shows: t(`home.widgets.${id}.shows`),
            dialog: widgets[id].body,
          }))}
        />
      </FolioSection>
    </>
  );
}

export { HomePins };
