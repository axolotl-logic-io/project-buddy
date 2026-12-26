"use client";

import { createContext } from "react";

const CloseDialogContext = createContext<(() => void) | undefined>(undefined);
CloseDialogContext.displayName = "Close Dialog";

export { CloseDialogContext };
