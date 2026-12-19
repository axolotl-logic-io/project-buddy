import type { JSX } from "react";

function settingsPageWithColumnMarker(
  columnEdge: string,
  settings: JSX.Element,
): JSX.Element {
  return (
    <>
      <p>{columnEdge}</p>
      {settings}
    </>
  );
}

export { settingsPageWithColumnMarker };
