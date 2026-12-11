import Link from "next/link";
import type { ComponentProps, JSX } from "react";

const HEADING_STYLES = {
  site: "font-(family-name:--display-font) font-(--display-weight) text-site-title tracking-(--display-tracking) sm:text-site-title-wide",
  page: "min-w-0 wrap-anywhere font-heading font-semibold text-page-heading-phone tracking-tight sm:text-page-heading",
  folio:
    "wrap-anywhere font-heading font-semibold text-page-heading-phone leading-tight first-letter:me-(--initial-gap) first-letter:font-(family-name:--initial-font) first-letter:font-normal first-letter:text-(color:--rubric) first-letter:text-folio-initial first-letter:leading-none focus:outline-none sm:text-page-heading",
  section: "font-heading font-semibold text-section-heading",
  header: "font-heading font-semibold text-header-title",
};

const TEXT_LINK_STYLE =
  "rounded-control underline decoration-(length:--line-width) decoration-line underline-offset-4 hover:text-primary hover:decoration-primary";

// Choose heading level for the document outline and size for its context.
function Heading({
  as: Element = "h2",
  size = "section",
  className = "",
  ...props
}: ComponentProps<"h2"> & {
  readonly as?: "h1" | "h2" | "h3";
  readonly size?: keyof typeof HEADING_STYLES;
}): JSX.Element {
  return (
    <Element
      {...props}
      className={`${HEADING_STYLES[size]} ${className}`}
      data-heading={size}
    />
  );
}

type TextLinkProps =
  | (Omit<ComponentProps<typeof Link>, "as"> & { readonly as?: "link" })
  | (ComponentProps<"a"> & { readonly as: "a" });

function TextLink(props: TextLinkProps): JSX.Element {
  if (props.as === "a") {
    const { as: _as, className = "", ...anchor } = props;
    return (
      <a
        {...anchor}
        className={`${TEXT_LINK_STYLE} ${className}`}
        data-text-link=""
      />
    );
  }
  const { as: _as, className = "", ...link } = props;
  return (
    <Link
      {...link}
      className={`${TEXT_LINK_STYLE} ${className}`}
      data-text-link=""
    />
  );
}

export { Heading, TextLink };
