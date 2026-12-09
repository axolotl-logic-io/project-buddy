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
import { FormStatus } from "@/components/ui/form-message.tsx";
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
      className="citation-choice"
      variant="quiet"
      disabled={defaultText === null}
      onClick={select}
    >
      <WorksCitedText entry={entry} />
      {defaultText !== null && (
        <span className="citation-default">
          {COPY.citationPreview(defaultText)}
        </span>
      )}
      {defaultText === null && (
        <span className="citation-default">{COPY.citationNeedsSync}</span>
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
    <div className="citation-groups">
      {groups
        .filter(({ references }) => references.length > 0)
        .map(({ id, name, references }) => (
          <section key={id}>
            <h3 className="citation-group-name">{name}</h3>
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
      <input
        ref={searchRef}
        id={searchId}
        className="input-field"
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
    <form className="citation-details" onSubmit={submit}>
      <p>
        <WorksCitedText entry={citation.entry} />
      </p>
      {citation.referenceId === null && (
        <p className="citation-missing">{COPY.noLongerInZotero}</p>
      )}
      <div className="grid gap-1">
        <label htmlFor={id}>{COPY.citationText}</label>
        <input
          className="input-field"
          id={id}
          value={text}
          onChange={change}
          aria-describedby={hint}
          aria-invalid={invalid}
        />
        <p id={hint} className="text-muted text-sm">
          {COPY.defaultCitationText(citation.defaultText)}
        </p>
        {invalid === true && <p role="alert">{COPY.citationLength}</p>}
      </div>
      <div className="citation-actions">
        <Button variant="danger" onClick={remove}>
          {COPY.remove}
        </Button>
        {citation.referenceId !== null && citation.href !== null && (
          <a
            className="button-quiet"
            href={citation.href}
            target="_blank"
            rel="noreferrer"
          >
            {COPY.openInZotero}
          </a>
        )}
        {citation.referenceId === null && (
          <Button variant="quiet" onClick={replace}>
            {COPY.replaceCitation}
          </Button>
        )}
        <Button className="citation-done" type="submit">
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
      className="paragraph-context-sheet citation-sheet"
      overlayClassName="paragraph-context-veil"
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
