"use client";

import type { Route } from "next";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { JSX, ReactNode } from "react";
import { mergeClasses } from "@/client/base/merge-classes.ts";
import { PinTableDialog } from "@/client/features/pins/pin-table-dialog.tsx";
import { FolioPin } from "@/client/features/pins/pinned-card.tsx";

const HEADER_CELL =
  "border-line-soft border-b py-1 font-normal text-muted text-xs tracking-wide";
const BODY_CELL = "border-line-row border-b align-middle";
const NAME =
  "inline-flex min-h-target items-center text-foreground no-underline";

interface PinTableRow<Id extends string> {
  readonly id: Id;
  readonly name: string;
  readonly glyph: ReactNode;
  readonly type?: string | undefined;
  readonly href?: Route | undefined;
  readonly dialog?: ReactNode;
  readonly marks?: ReactNode;
  readonly shows?: string | undefined;
  readonly pinnable?: boolean | undefined;
}

function PinTable<Id extends string>({
  rows,
  pinned,
  place,
  labelledBy,
  onPin,
}: {
  readonly rows: readonly PinTableRow<Id>[];
  readonly pinned: ReadonlySet<Id>;
  readonly place: string;
  readonly labelledBy: string;
  readonly onPin: (id: Id, pinned: boolean) => void;
}): JSX.Element {
  const t = useTranslations();
  return (
    <table
      className="w-full border-collapse text-base"
      aria-labelledby={labelledBy}
    >
      <thead>
        <tr>
          <th
            scope="col"
            className={mergeClasses(HEADER_CELL, "w-target text-start")}
          >
            <span className="sr-only">{t("pinTable.pinned")}</span>
          </th>
          <th
            scope="col"
            className={mergeClasses(HEADER_CELL, "ps-7.5 pe-1.5 text-start")}
          >
            {t("pinTable.name")}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map(
          ({ id, name, glyph, type, href, dialog, marks, shows, pinnable }) => {
            const isPinned = pinned.has(id);
            let title = (
              <span className={mergeClasses(NAME, "wrap-anywhere")}>
                {name}
              </span>
            );
            if (href !== undefined) {
              title = (
                <Link
                  className={mergeClasses(NAME, "hover:underline")}
                  href={href}
                >
                  <span className="wrap-anywhere">{name}</span>
                </Link>
              );
            } else if (dialog !== undefined) {
              title = <PinTableDialog name={name}>{dialog}</PinTableDialog>;
            }
            return (
              <tr key={id}>
                <td className={mergeClasses(BODY_CELL, "w-target")}>
                  {pinnable !== false && (
                    <FolioPin
                      id={id}
                      name={name}
                      pinned={isPinned}
                      place={place}
                      onPin={onPin}
                    />
                  )}
                </td>
                <th
                  scope="row"
                  className={mergeClasses(
                    BODY_CELL,
                    "pe-1.5 text-start font-normal",
                  )}
                >
                  <div className="flex items-center">
                    <span className="w-6 shrink-0 text-primary">
                      {glyph}
                      {type !== undefined && (
                        <span className="sr-only">{`${type} `}</span>
                      )}
                    </span>
                    <div className="min-w-0 flex-1 ps-1.5">
                      {marks === undefined && title}
                      {marks !== undefined && (
                        <span className="flex flex-wrap items-center gap-x-2">
                          {title}
                          {marks}
                        </span>
                      )}
                      {shows !== undefined && (
                        <span className="block pb-1.5 text-sm text-muted">
                          {shows}
                        </span>
                      )}
                    </div>
                  </div>
                </th>
              </tr>
            );
          },
        )}
      </tbody>
    </table>
  );
}

export { PinTable };
