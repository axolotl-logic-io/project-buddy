"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { type JSX, type ReactNode, use, useId } from "react";
import { Button } from "@/client/base/button.tsx";
import { buttonAppearance } from "@/client/base/button-appearance.ts";
import { CloseDialogContext } from "@/client/base/dialog-close.ts";
import { HeldRoom } from "@/client/base/held-room.tsx";
import { Icon } from "@/client/base/icon.tsx";
import { mergeClasses } from "@/client/base/merge-classes.ts";
import { TextLink } from "@/client/base/typography.tsx";
import {
  FIGHT_HEADING_CLASSES,
  FIGHT_LABEL_CLASSES,
} from "@/client/features/fights/fight-classes.ts";
import { FightPortrait } from "@/client/features/fights/fight-portrait.tsx";
import {
  FightHitPoints,
  FightStatSheet,
} from "@/client/features/fights/fight-stats.tsx";
import type { FightView } from "@/client/features/fights/fight-view.ts";
import { HealthChange } from "@/client/features/fights/health-change.tsx";
import { useFlee } from "@/client/features/fights/use-flee.ts";
import { STREAKS_ID } from "@/client/features/streaks/streaks-id.ts";
import type { FightInProgress } from "@/domain/features/fights/fight.ts";
import type { FightResult } from "@/domain/features/health/health.ts";
import { BADLANDS_PATH } from "@/shared/constants/routes.ts";

const OUTCOME_TONES: Readonly<Record<FightResult["outcome"], string>> = {
  slaying: "text-experience",
  defeated: "text-health",
  fled: "text-muted",
};

function ResultEffects({
  result: { experience, health },
}: {
  readonly result: FightResult;
}): JSX.Element | null {
  const t = useTranslations();
  if (experience <= 0 && health >= 0) {
    return null;
  }
  return (
    <ul
      aria-label={t("fights.effects")}
      className="mt-1 flex flex-wrap gap-x-3 text-sm"
    >
      {experience > 0 && (
        <HealthChange kind="experience">
          {t("experience.worth", { experience })}
        </HealthChange>
      )}
      {health < 0 && (
        <HealthChange kind="damage">
          {t("fights.healthLost", { amount: -health })}
        </HealthChange>
      )}
    </ul>
  );
}

function OutcomeBadge({ outcome }: Pick<FightResult, "outcome">): JSX.Element {
  const t = useTranslations();
  return (
    <p
      className={mergeClasses(
        "rounded-full border border-current px-2.5 py-0.5 font-heading text-sm font-semibold",
        OUTCOME_TONES[outcome],
      )}
    >
      {t(`fights.outcome.${outcome}`)}
    </p>
  );
}

function FightOutcome({
  result,
}: {
  readonly result: FightResult;
}): JSX.Element {
  const t = useTranslations();
  return (
    <>
      <p className="mt-2 font-heading text-sm text-muted italic">
        {t(`fights.result.${result.outcome}`, { monster: result.monster.name })}
      </p>
      <ResultEffects result={result} />
    </>
  );
}

function FightProgress({
  fight,
}: {
  readonly fight: FightInProgress;
}): JSX.Element {
  return (
    <>
      <div className="mt-2">
        <FightHitPoints
          hitPointsLeft={fight.hitPointsLeft}
          monster={fight.monster}
        />
      </div>
      <FightStatSheet monster={fight.monster} />
    </>
  );
}

function FightCardLayout({
  headingId,
  figure,
  children,
}: {
  readonly headingId: string;
  readonly figure: ReactNode;
  readonly children: ReactNode;
}): JSX.Element {
  const hasFigure = figure !== undefined;
  const Surface = hasFigure ? "section" : "div";
  return (
    <Surface
      aria-labelledby={hasFigure ? headingId : undefined}
      className="@container relative min-w-0 flex-1"
    >
      {hasFigure && (
        <div className="absolute inset-y-0 inset-s-0 grid overflow-hidden rounded-es-box">
          {figure}
        </div>
      )}
      <HeldRoom>
        <div
          className={mergeClasses(
            "flex min-w-0 flex-col p-3",
            hasFigure &&
              "ms-fight-illustration min-h-fight-card @max-fight-stats:min-h-fight-card-narrow",
          )}
        >
          {children}
        </div>
      </HeldRoom>
    </Surface>
  );
}

interface FightCardProps {
  readonly view: Pick<FightView, "fight" | "result" | "needsHealing">;
}

function FightCardContents({
  view: { fight, result, needsHealing },
}: FightCardProps): JSX.Element {
  const t = useTranslations();
  const headingId = useId();
  const { busy, flee, headingRef } = useFlee(fight);
  const closeDialog = use(CloseDialogContext);
  const shown = fight === undefined ? result : undefined;
  const monster = fight?.monster ?? shown?.monster;
  let figure: ReactNode;
  if (fight !== undefined) {
    figure = (
      <FightPortrait monster={fight.monster} variant="sheet">
        <Button attached={true} busy={busy} onClick={flee} variant="secondary">
          {t("fights.flee")}
        </Button>
      </FightPortrait>
    );
  } else if (shown !== undefined) {
    figure = <FightPortrait monster={shown.monster} variant="result" />;
  }
  return (
    <FightCardLayout headingId={headingId} figure={figure}>
      {monster === undefined ? (
        <>
          <h4 className="sr-only" id={headingId} ref={headingRef} tabIndex={-1}>
            {t("home.widgets.fight.name")}
          </h4>
          {!needsHealing && (
            <p className="mt-1 text-sm text-muted">
              {t("fights.noMonster", { button: t("fights.choose") })}
            </p>
          )}
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-x-2">
            <h4
              className={FIGHT_HEADING_CLASSES}
              id={headingId}
              ref={headingRef}
              tabIndex={-1}
            >
              {monster.name}
            </h4>
            {shown !== undefined && <OutcomeBadge outcome={shown.outcome} />}
          </div>
          <p className={FIGHT_LABEL_CLASSES}>
            {shown === undefined
              ? t("home.widgets.fight.name")
              : t("fights.resultHeading")}
          </p>
        </>
      )}
      {shown !== undefined && <FightOutcome result={shown} />}
      {fight !== undefined && <FightProgress fight={fight} />}
      {needsHealing === true && (
        <p className="mt-auto pt-2.5 text-sm wrap-anywhere">
          {t("fights.noHealth")}{" "}
          <TextLink
            className="pointer-coarse:inline-flex pointer-coarse:min-h-target pointer-coarse:max-w-full pointer-coarse:min-w-target pointer-coarse:items-center pointer-coarse:wrap-anywhere"
            href={`/#${STREAKS_ID}`}
            onNavigate={(): void => {
              closeDialog?.();
            }}
          >
            {t("fights.healAction")}
          </TextLink>
        </p>
      )}
      {fight === undefined && !needsHealing && (
        <div className="mt-auto pt-2.5">
          <Link
            href={BADLANDS_PATH}
            {...buttonAppearance({
              className: "text-sm",
              variant: "secondary",
            })}
          >
            {t("fights.choose")} <Icon name="arrow-right" />
          </Link>
        </div>
      )}
    </FightCardLayout>
  );
}

function FightCard(props: FightCardProps): JSX.Element {
  const { fight, result } = props.view;
  return <FightCardContents key={fight?.id ?? result?.fightId} {...props} />;
}

export { FightCard };
