"use client";

import {
  type JSX,
  type ReactNode,
  use,
  useCallback,
  useMemo,
  useState,
} from "react";

import { HeaderPanelContext } from "@/client/shared/header-panel-context.ts";

// The header and content route slots share their portal target here.
function HeaderPanel({
  children,
}: {
  readonly children: ReactNode;
}): JSX.Element {
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [shell, setShell] = useState<HTMLDivElement | null>(null);
  const value = useMemo(() => ({ host, setHost, shell }), [host, shell]);
  return (
    <HeaderPanelContext value={value}>
      <div data-header-shell="" ref={setShell}>
        {children}
      </div>
    </HeaderPanelContext>
  );
}

function HeaderPanelControl({
  className,
}: {
  readonly className: string;
}): JSX.Element {
  const setHost = use(HeaderPanelContext)?.setHost;
  // React attaches this ref when the header hydrates or returns to view.
  // A header leaving after its successor arrived must leave that host alone.
  const register = useCallback(
    (host: HTMLDivElement | null): (() => void) | undefined => {
      if (host === null || setHost === undefined) {
        return;
      }
      setHost(host);
      return (): void => {
        setHost((current) => {
          if (current === host) {
            return null;
          }
          return current;
        });
      };
    },
    [setHost],
  );
  return <div className={className} ref={register} />;
}

export { HeaderPanel, HeaderPanelControl };
