// Next bundles its own App Router runtime without separate type declarations.
declare module "next/dist/compiled/react" {
  export { Activity, act, createElement, use } from "react";
}

declare module "next/dist/compiled/react-dom/client" {
  export { hydrateRoot } from "react-dom/client";
}

declare module "next/dist/compiled/react-dom/server.browser" {
  export { renderToString } from "react-dom/server";
}
