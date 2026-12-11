import Link from "next/link";
import type { JSX } from "react";
import { Button } from "@/components/ui/button.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { GRIMOIRE_COPY } from "@/ui/copy/grimoire.ts";

// New rite, at the end of the Grimoire's trail band. On a narrow phone it
// keeps its plus and drops its words from view.
function NewRite(): JSX.Element {
  return (
    <div className="ml-auto flex shrink-0 items-center self-center">
      <Button asChild={true}>
        <Link href="/grimoire/new">
          <Icon name="plus" />
          <span className="max-phone-title:sr-only">
            {GRIMOIRE_COPY.create}
          </span>
        </Link>
      </Button>
    </div>
  );
}

export { NewRite };
