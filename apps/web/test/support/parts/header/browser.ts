function trailContent(): Element | null {
  // The layout box inside the breadcrumb landmark has no role of its own.
  return document.querySelector(".trail-content");
}

function questLayoutContent(): Element | null {
  // The layout box includes the provision for the docked quest panel.
  return document.querySelector(".quest-layout");
}

export { questLayoutContent, trailContent };
