"use client";

import dynamic from "next/dynamic";

// Server-render the formatted text so it stays visible while the browser
// loads the renderer for the transcript.
const Markdown = dynamic(() =>
  import("@/components/markdown-content.tsx").then((module) => module.Markdown),
);

export { Markdown };
