import type { JSX } from "react";
import { FightTimeLeft } from "@/components/fight-time-left.tsx";
import type { FightDeadline } from "@/fights/fight.ts";
import type { Monster } from "@/fights/monsters.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";

// What a fight with a monster means before the user starts or joins it:
// which tasks count, what each missed period of a recurring task costs,
// the experience a Slaying gives and the time to slay it. A fight under
// way shows the time it has left.
function FightBriefing({
  monster,
  tasks,
  deadline,
}: {
  readonly monster: Monster;
  readonly tasks: string;
  readonly deadline?: FightDeadline | undefined;
}): JSX.Element {
  let time: JSX.Element | string = FIGHTS_COPY.noTimeLimit;
  if (deadline !== undefined) {
    time = <FightTimeLeft {...deadline} />;
  } else if (monster.fightDays !== undefined) {
    time = FIGHTS_COPY.timeLimit(monster.fightDays);
  }
  return (
    <dl className="fight-briefing">
      <div>
        <dt>{FIGHTS_COPY.briefingTasks}</dt>
        <dd>{tasks}</dd>
      </div>
      <div>
        <dt>{FIGHTS_COPY.briefingDamage}</dt>
        <dd className="text-health">
          {FIGHTS_COPY.healthLost(monster.attack)}
        </dd>
      </div>
      <div>
        <dt>{FIGHTS_COPY.briefingSlaying}</dt>
        <dd className="text-experience">
          {FIGHTS_COPY.experienceGained(monster.hitPoints)}
        </dd>
      </div>
      <div>
        <dt>{FIGHTS_COPY.briefingTime}</dt>
        <dd>{time}</dd>
      </div>
    </dl>
  );
}

export { FightBriefing };
