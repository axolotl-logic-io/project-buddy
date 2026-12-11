import type { JSX, ReactNode } from "react";
import { FolioDivider } from "@/components/ui/folio-divider.tsx";
import { Ornament } from "@/components/ui/ornament.tsx";
import { Panel } from "@/components/ui/panel.tsx";
import { Heading } from "@/components/ui/typography.tsx";
import { SITE_COPY } from "@/ui/copy/site.ts";

// The frame of the pages a signed-out visitor sees: the sign-in page, the
// sign-up page and the page a sign-in link opens. A narrow panel in the
// middle of the page, under the site's name and the page's intro.
export function SignInPanel({
  intro,
  children,
}: {
  readonly intro: ReactNode;
  readonly children: ReactNode;
}): JSX.Element {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-16 sm:px-6">
      <Panel className="flex w-full max-w-sm flex-col gap-6" emphasis="feature">
        <div className="flex flex-col items-center gap-2 text-center">
          <Ornament kind="emblem" />
          <Heading as="h1" size="site">
            {SITE_COPY.name}
          </Heading>
          <FolioDivider />
          <p className="w-full break-words text-left text-muted">{intro}</p>
        </div>
        {children}
      </Panel>
    </div>
  );
}
