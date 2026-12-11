"use client";

import { Clock } from "lucide-react";
import { useRouter } from "next/navigation";
import { type JSX, useEffect, useState } from "react";
import { FIGHT_STAT_CLASSES } from "@/components/fight-classes.ts";
import { type FightDeadline, MINUTE_MS } from "@/fights/fight.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";

function FightTimeLeft({
  at,
  timeLeft,
  className = "",
}: FightDeadline & { readonly className?: string }): JSX.Element {
  const router = useRouter();
  const deadline = at.getTime();
  const [remaining, setRemaining] = useState(timeLeft);
  useEffect(() => {
    const interval = setInterval(() => {
      setRemaining(Math.max(0, deadline - Date.now()));
    }, MINUTE_MS);
    const expiration = setTimeout(
      () => {
        clearInterval(interval);
        setRemaining(0);
        router.refresh();
      },
      Math.max(0, deadline - Date.now()),
    );
    return (): void => {
      clearInterval(interval);
      clearTimeout(expiration);
    };
  }, [deadline, router]);
  return (
    <span className={`${FIGHT_STAT_CLASSES} text-muted ${className}`}>
      <Clock aria-hidden="true" />
      {FIGHTS_COPY.timeLeft(remaining)}
    </span>
  );
}

export { FightTimeLeft };
