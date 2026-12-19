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
import { FormDialog } from "@/client/shared/form-dialog.tsx";
import { Button } from "@/client/shared/ui/button.tsx";
import { DialogActions } from "@/client/shared/ui/dialog-actions.tsx";
import { SearchField } from "@/client/shared/ui/search-field.tsx";
import {
  CITATION_TEXT,
  type Citation,
  type CitationCollection,
  type CitationReference,
  matchingReferences,
} from "@/shared/domain/essays/citation.ts";
import { ESSAY_COPY as COPY } from "@/shared/presentation/copy/essay.ts";
import { buttonAppearance } from "@/shared/presentation/ui/button-appearance.ts";
import { TextInput } from "@/shared/presentation/ui/field-control.tsx";
import { Alert, FormStatus } from "@/shared/presentation/ui/form-message.tsx";
import { WorksCitedText } from "@/shared/presentation/zotero/works-cited-text.tsx";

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
      className="flex-col items-start gap-1"
      variant="item"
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
  const searchRef = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    searchRef.current?.focus();
  }, []);
  const change = useCallback((value: string): void => {
    setSearch(value);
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
      <SearchField
        inputRef={searchRef}
        label={COPY.citationSearch}
        value={search}
        onValueChange={change}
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
  const [draft, setDraft] = useState<string | undefined>(undefined);
  const text = draft ?? citation.text;
  const [invalid, setInvalid] = useState(false);
  const id = useId();
  const hint = `${id}-hint`;
  const submit = useCallback(
    (event: SubmitEvent<HTMLFormElement>): void => {
      event.preventDefault();
      if (draft === undefined) {
        done(citation.ownText);
        return;
      }
      if (draft.trim() === "") {
        done(null);
        return;
      }
      const own = CITATION_TEXT.safeParse(draft).data;
      if (own === undefined) {
        setInvalid(true);
      } else {
        done(own);
      }
    },
    [citation.ownText, done, draft],
  );
  const change = useCallback((event: ChangeEvent<HTMLInputElement>): void => {
    setInvalid(false);
    setDraft(event.currentTarget.value);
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
        {invalid === true && (
          <Alert variant="inline">{COPY.citationLength}</Alert>
        )}
      </div>
      <DialogActions>
        <Button tone="danger" onClick={remove}>
          {COPY.remove}
        </Button>
        {citation.referenceId !== null && citation.href !== null && (
          <a
            href={citation.href}
            target="_blank"
            rel="noreferrer"
            {...buttonAppearance({ variant: "link" })}
          >
            {COPY.openInZotero}
          </a>
        )}
        {citation.referenceId === null && (
          <Button variant="link" onClick={replace}>
            {COPY.replaceCitation}
          </Button>
        )}
        <Button type="submit">{COPY.citationDone}</Button>
      </DialogActions>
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
  readonly restoreFocus: () => boolean;
}): JSX.Element {
  let title: string = COPY.citation;
  if (picker) {
    title = COPY.citationPicker;
  }
  const focusInput = useCallback((popup: HTMLDivElement): boolean => {
    if (popup instanceof HTMLElement) {
      const input = popup.querySelector("input");
      if (input !== null) {
        input.focus();
        return false;
      }
    }
    return true;
  }, []);
  return (
    <FormDialog
      sheet={true}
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
