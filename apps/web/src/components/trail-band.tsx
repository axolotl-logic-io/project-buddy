import type { Route } from "next";
import Link from "next/link";
import type { JSX } from "react";
import type { Breadcrumb } from "@/components/breadcrumb.ts";
import { SITE_COPY } from "@/ui/copy/site.ts";

// A breadcrumb that leads somewhere: every one but the current page.
function isLink(item: Breadcrumb): item is Breadcrumb & { href: Route } {
  return item.href !== undefined;
}

// The links to the pages above the current page, small and muted, lead
// into the current page's name. Each parent is a full-size target with
// its whole name available to assistive technology.
// The last item is the current page; an empty trail draws no content.
function TrailBand({
  items,
  compactTitle = false,
}: {
  readonly items: readonly Breadcrumb[];
  readonly compactTitle?: boolean;
}): JSX.Element | null {
  const current = items.at(-1);
  if (current === undefined) {
    return null;
  }
  const parents = items.slice(0, -1).filter(isLink);
  const nearest = parents.at(-1);
  const compactOnPhone =
    compactTitle === true ||
    current.action !== undefined ||
    nearest?.href.startsWith("/quests/") === true;
  return (
    <div
      className="trail-content group/trail ms-trail-start me-(--trail-end) trail-has-timer:me-0 flex min-w-0 flex-1 items-center gap-2 motion-safe:trail-shell-slide:transition-trail-panels max-trail-compact:trail-has-timer:ms-trail-timed-start max-trail-compact:trail-has-timer:gap-1 max-trail-compact:data-[compact-phone=true]:gap-0 lg:trail-site-docked:ms-trail-docked-start"
      data-compact-phone={compactOnPhone}
      data-compact-title={compactTitle}
    >
      {parents.length > 0 && (
        <nav
          aria-label={SITE_COPY.breadcrumbs}
          className="shrink-1000 text-muted text-sm max-trail-compact:trail-has-timer:min-w-(--target-size)"
        >
          <ol className="grid auto-cols-breadcrumbs grid-flow-col items-baseline gap-1.5 max-trail-compact:trail-has-timer:auto-cols-breadcrumb-targets">
            {parents.map((parent) => (
              <li
                className="flex min-w-0 items-baseline gap-1.5 max-trail-compact:first:not-last:hidden"
                key={`${parent.href}/${parent.label}`}
              >
                <Link
                  className="-my-target-reach block min-w-(--target-size) truncate rounded-control py-target-reach underline underline-offset-4 hover:text-foreground"
                  href={parent.href}
                  title={parent.label}
                >
                  {parent.label}
                </Link>
                {parent.action}
                <span
                  aria-hidden="true"
                  className="shrink-0 max-trail-compact:trail-has-timer:hidden"
                >
                  {SITE_COPY.breadcrumbSeparator}
                </span>
              </li>
            ))}
          </ol>
        </nav>
      )}
      {/* page-error.tsx finds the band's heading by data-trail-heading. */}
      <h1
        className="wrap-anywhere font-(family-name:--display-font) line-clamp-2 min-w-0 font-(--display-weight) text-section-heading leading-(--trail-heading-leading) tracking-(--display-tracking) group-data-[compact-title=true]/trail:text-section-heading group-data-[compact-title=true]/trail:leading-trail-title-compact max-trail-compact:trail-has-timer:block max-trail-compact:trail-has-timer:truncate max-trail-compact:trail-has-timer:text-base max-trail-compact:group-data-[compact-phone=true]/trail:block max-trail-compact:group-data-[compact-phone=true]/trail:truncate max-trail-compact:group-data-[compact-phone=true]/trail:text-base sm:text-page-heading-phone"
        data-trail-heading=""
      >
        {current.label}
      </h1>
      {current.action}
    </div>
  );
}

export { TrailBand };
