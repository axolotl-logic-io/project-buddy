import type { JSX } from "react";

// A quiet rule between a page's sections: a hairline that fades at both
// ends, so it reads as a break rather than a border. The folio divider is the
// ornamented rule for a bigger break.
function SectionRule({
  className = "",
}: {
  readonly className?: string;
} = {}): JSX.Element {
  return (
    <div
      className={`h-(--rule-width) bg-section-rule ${className}`}
      aria-hidden="true"
    />
  );
}

export { SectionRule };
