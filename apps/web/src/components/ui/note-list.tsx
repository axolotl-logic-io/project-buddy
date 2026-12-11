import type { ComponentProps, JSX, ReactNode } from "react";

const NOTE_LIST_GAP = {
  margin: "gap-2.5",
  item: "gap-4",
};

function NoteList({
  variant = "margin",
  ...props
}: Omit<ComponentProps<"ol">, "className"> & {
  readonly variant?: keyof typeof NOTE_LIST_GAP;
}): JSX.Element {
  return (
    <ol
      {...props}
      className={`m-0 flex list-none flex-col p-0 ${NOTE_LIST_GAP[variant]}`}
    />
  );
}

function NoteEntry({
  children,
}: {
  readonly children: ReactNode;
}): JSX.Element {
  return (
    <li className="relative border-header-gold border-s ps-2.5">{children}</li>
  );
}

function NoteBody({
  text,
  metadata,
  item = false,
}: {
  readonly text: string;
  readonly metadata: ReactNode;
  readonly item?: boolean;
}): JSX.Element {
  let reading = "text-sm leading-snug";
  if (item === true) {
    reading = "text-base leading-relaxed";
  }
  return (
    <>
      <p
        className={`wrap-anywhere m-0 whitespace-pre-line font-heading italic ${reading}`}
      >
        {text}
      </p>
      <p className="wrap-anywhere m-0 mt-0.5 flex flex-wrap items-center gap-x-1.5 text-muted text-xs [&>*+*]:before:me-1.5 [&>*+*]:before:inline-block [&>*+*]:before:no-underline [&>*+*]:before:content-(--content-note-separator)">
        {metadata}
      </p>
    </>
  );
}

export { NoteBody, NoteEntry, NoteList };
