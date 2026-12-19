import type { JSX } from "react";
import { NotificationExample } from "./notification-example.fixture.tsx";

const SAVE = "Save spell";

const SAVED = "Spell added.";

const UNDONE = "Spell removed.";

const UNDO = "Undo";

const OPEN = "Open editor";

const CLOSE = "Close editor";

const COPY = "Copy";

const COPIED = "Copied.";

const FOLLOWING = "Following content";
function notificationExampleFixture(): JSX.Element {
  return (
    <NotificationExample
      saveLabel={SAVE}
      saved={SAVED}
      undone={UNDONE}
      undoLabel={UNDO}
      openLabel={OPEN}
      closeLabel={CLOSE}
      copyLabel={COPY}
      copied={COPIED}
      following={FOLLOWING}
    />
  );
}

export {
  CLOSE,
  COPIED,
  COPY,
  FOLLOWING,
  notificationExampleFixture,
  OPEN,
  SAVE,
  SAVED,
  UNDO,
  UNDONE,
};
