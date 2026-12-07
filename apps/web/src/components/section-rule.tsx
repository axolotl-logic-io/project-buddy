import type { JSX } from "react";

// A quiet rule between a page's sections: a hairline that fades at both
// ends, so it reads as a break rather than a border. FolioDivider is the
// ornamented rule for a bigger break.
function SectionRule(): JSX.Element {
  return <div className="section-rule" aria-hidden="true" />;
}

export { SectionRule };
