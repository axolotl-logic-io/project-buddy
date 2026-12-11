"use client";

import {
  type ChangeEvent,
  type JSX,
  type ReactNode,
  type SubmitEvent,
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { FormDialog } from "@/components/form-dialog.tsx";
import { Button } from "@/components/ui/button.tsx";
import { TextInput } from "@/components/ui/field-control.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { WorksCitedText } from "@/components/zotero/zotero-references.tsx";
import {
  CITATION_TEXT,
  type Citation,
  type CitationCollection,
  type CitationReference,
  matchingReferences,
} from "@/essays/citation.ts";
import { ESSAY_COPY as COPY } from "@/ui/copy/essay.ts";

function ReferenceChoice({
  reference,
  choose,
}: {
  readonly reference: CitationReference;
  readonly choose: (reference: CitationReference) => void;
}): JSX.Element {
  const select = useCallback((): void => {
    choose(reference);
  }, [choose, reference]);
  const { entry, defaultText } = reference;
  return (
    <Button
      className="flex w-full flex-col items-start gap-1 rounded-none border-0 border-line/55 border-b px-2 py-2.5 text-start font-normal no-underline hover:bg-primary/15 focus-visible:bg-primary/15"
      variant="quiet"
      disabled={defaultText === null}
      onClick={select}
    >
      <WorksCitedText entry={entry} />
      {defaultText !== null && (
        <span className="font-semibold text-muted text-sm">
          {COPY.citationPreview(defaultText)}
        </span>
      )}
      {defaultText === null && (
        <span className="font-semibold text-muted text-sm">
          {COPY.citationNeedsSync}
        </span>
      )}
    </Button>
  );
}

function CitationGroups({
  groups,
  choose,
}: {
  readonly groups: readonly CitationCollection[];
  readonly choose: (reference: CitationReference) => void;
}): JSX.Element {
  return (
    <div>
      {groups
        .filter(({ references }) => references.length > 0)
        .map(({ id, name, references }) => (
          <section className="grid" key={id}>
            <h3 className="mt-2 mb-1 font-semibold text-muted text-sm">
              {name}
            </h3>
            {references.map((reference) => (
              <ReferenceChoice
                key={reference.id}
                reference={reference}
                choose={choose}
              />
            ))}
          </section>
        ))}
    </div>
  );
}

function CitationPicker({
  collections,
  choose,
}: {
  readonly collections: readonly CitationCollection[];
  readonly choose: (reference: CitationReference) => void;
}): JSX.Element {
  const [search, setSearch] = useState("");
  const [showBuried, setShowBuried] = useState(false);
  const searchId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    searchRef.current?.focus();
  }, []);
  const change = useCallback((event: ChangeEvent<HTMLInputElement>): void => {
    setSearch(event.currentTarget.value);
    setShowBuried(false);
  }, []);
  const toggleBuried = useCallback((): void => {
    setShowBuried((shown) => !shown);
  }, []);
  if (collections.length === 0) {
    return <p>{COPY.noCitationCollections}</p>;
  }
  const { groups, buried, buriedCount } = matchingReferences(
    collections,
    search,
  );
  const visible = groups.some(({ references }) => references.length > 0);
  let showLabel: string = COPY.showBuried;
  if (showBuried === true) {
    showLabel = COPY.hideBuried;
  }
  return (
    <>
      <label className="sr-only" htmlFor={searchId}>
        {COPY.citationSearch}
      </label>
      <TextInput
        ref={searchRef}
        id={searchId}
        type="search"
        placeholder={COPY.citationSearch}
        value={search}
        onChange={change}
      />
      <CitationGroups groups={groups} choose={choose} />
      {!visible && buriedCount === 0 && (
        <FormStatus icon="search">
          {search.trim() !== "" && COPY.noMatchingReferences}
          {search.trim() === "" && COPY.noReferences}
        </FormStatus>
      )}
      {buriedCount > 0 && (
        <FormStatus
          icon="search"
          actions={
            <Button
              variant="secondary"
              aria-expanded={showBuried}
              onClick={toggleBuried}
            >
              {showLabel}
            </Button>
          }
        >
          {COPY.buriedMatches(buriedCount)}
        </FormStatus>
      )}
      {showBuried === true && (
        <CitationGroups groups={buried} choose={choose} />
      )}
    </>
  );
}

function CitationDetails({
  citation,
  done,
  remove,
  replace,
}: {
  readonly citation: Citation;
  readonly done: (ownText: string | null) => void;
  readonly remove: () => void;
  readonly replace: () => void;
}): JSX.Element {
  const [text, setText] = useState(citation.text);
  const [edited, setEdited] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const id = useId();
  const hint = `${id}-hint`;
  const submit = useCallback(
    (event: SubmitEvent<HTMLFormElement>): void => {
      event.preventDefault();
      if (edited === false) {
        done(citation.ownText);
        return;
      }
      if (text.trim() === "") {
        done(null);
        return;
      }
      const own = CITATION_TEXT.safeParse(text).data;
      if (own === undefined) {
        setInvalid(true);
      } else {
        done(own);
      }
    },
    [citation.ownText, done, edited, text],
  );
  const change = useCallback((event: ChangeEvent<HTMLInputElement>): void => {
    setInvalid(false);
    setEdited(true);
    setText(event.currentTarget.value);
  }, []);
  return (
    <form className="wrap-anywhere grid min-w-0 gap-3" onSubmit={submit}>
      <p>
        <WorksCitedText entry={citation.entry} hanging={false} />
      </p>
      {citation.referenceId === null && (
        <p className="bg-field/70 text-muted">{COPY.noLongerInZotero}</p>
      )}
      <div className="grid gap-1">
        <label htmlFor={id}>{COPY.citationText}</label>
        <TextInput
          id={id}
          value={text}
          onChange={change}
          aria-describedby={hint}
          aria-invalid={invalid}
        />
        <p id={hint} className="text-muted text-sm">
          {COPY.defaultCitationText(citation.defaultText)}
        </p>
        {invalid === true && <Alert boxed={false}>{COPY.citationLength}</Alert>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="danger" onClick={remove}>
          {COPY.remove}
        </Button>
        {citation.referenceId !== null && citation.href !== null && (
          <Button asChild={true} variant="quiet">
            <a href={citation.href} target="_blank" rel="noreferrer">
              {COPY.openInZotero}
            </a>
          </Button>
        )}
        {citation.referenceId === null && (
          <Button variant="quiet" onClick={replace}>
            {COPY.replaceCitation}
          </Button>
        )}
        <Button className="ms-auto" type="submit">
          {COPY.citationDone}
        </Button>
      </div>
    </form>
  );
}

function CitationSheet({
  children,
  picker,
  close,
  restoreFocus,
}: {
  readonly children: ReactNode;
  readonly picker: boolean;
  readonly close: (open: boolean) => void;
  readonly restoreFocus: (event: Event) => void;
}): JSX.Element {
  let title: string = COPY.citation;
  if (picker) {
    title = COPY.citationPicker;
  }
  const focusInput = useCallback((event: Event): void => {
    const input = document.querySelector(".citation-sheet input");
    if (input instanceof HTMLInputElement) {
      event.preventDefault();
      input.focus();
    }
  }, []);
  return (
    <FormDialog
      className="citation-sheet"
      sheet={true}
      lightShade={true}
      title={title}
      closeLabel={COPY.close}
      trigger={null}
      open={true}
      onOpenChange={close}
      onCloseAutoFocus={restoreFocus}
      onOpenAutoFocus={focusInput}
    >
      {children}
    </FormDialog>
  );
}

export { CitationDetails, CitationPicker, CitationSheet };
