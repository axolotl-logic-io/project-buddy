import { useCallback, useMemo, useState } from "react";
import type { GrimoireSharing } from "@/shared/contracts/grimoires/membership.ts";
import type { PassageKind } from "@/shared/domain/passages/passage.ts";
import { GRIMOIRE_SHARING_COPY } from "@/shared/presentation/copy/grimoire-members.ts";
import { PASSAGES_COPY } from "@/shared/presentation/copy/passages.ts";

interface GrimoireChoice {
  readonly id: string;
  readonly name: string;
  readonly sharing: GrimoireSharing;
}

interface PassageChoice {
  readonly id: string;
  readonly name: string;
  readonly type: PassageKind;
}

interface Destination<Grimoire, Scroll> {
  readonly questId: string;
  readonly quest: Grimoire | undefined;
  readonly scroll: Scroll | undefined;
  readonly chooseGrimoire: (id?: string) => void;
  readonly passageField: {
    readonly value: string;
    readonly onValueChange: (id: string) => void;
    readonly options: readonly {
      value: string;
      label: string;
      description?: string;
    }[];
  };
}

function grimoireOption(
  { id, name, sharing }: GrimoireChoice,
  disabled = false,
): { value: string; label: string; disabled: boolean } {
  return {
    value: id,
    label: GRIMOIRE_SHARING_COPY.option(name, sharing),
    disabled,
  };
}

// When the quest changes, select its first available scroll.
function usePassageDestination<
  Scroll extends PassageChoice,
  Grimoire extends GrimoireChoice & { readonly passages: readonly Scroll[] },
>(
  quests: readonly Grimoire[],
  initialGrimoireId: string,
  omitPassage?: string,
): Destination<Grimoire, Scroll> {
  const [chosenGrimoire, setChosenGrimoire] = useState<string | undefined>(
    undefined,
  );
  const [chosenPassage, setChosenPassage] = useState<string | undefined>(
    undefined,
  );
  const questId = chosenGrimoire ?? initialGrimoireId;
  const chooseGrimoire = useCallback((id?: string): void => {
    setChosenGrimoire(id);
    setChosenPassage(undefined);
  }, []);
  const { quest, scroll, options } = useMemo(() => {
    const target = quests.find(({ id }) => id === questId);
    const passages =
      target?.passages.filter(({ id }) => id !== omitPassage) ?? [];
    return {
      quest: target,
      scroll: passages.find(({ id }) => id === chosenPassage) ?? passages[0],
      options: passages.map(({ id, name, type }) => ({
        value: id,
        label: name,
        description: PASSAGES_COPY.kinds[type],
      })),
    };
  }, [chosenPassage, omitPassage, questId, quests]);
  return {
    questId,
    quest,
    scroll,
    chooseGrimoire,
    passageField: {
      value: scroll?.id ?? "",
      onValueChange: setChosenPassage,
      options,
    },
  };
}

export { grimoireOption, usePassageDestination };
