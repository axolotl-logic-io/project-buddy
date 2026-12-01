interface SettleOptions {
  readonly target?: Element | Document;
  readonly description?: string;
  readonly timeout?: number;
}

// Waits through a paint, including engines that apply styles after the first
// animation frame callback.
async function nextRenderingUpdate(): Promise<number> {
  return await new Promise<number>((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve(performance.now()));
    });
  });
}

// Waits for the site's layout and every finite animation to settle. Supplying
// a target limits the wait to its animations, for component browser tests.
// This function can also run as a serialized Playwright page callback.
async function settle(options: SettleOptions = {}): Promise<void> {
  const { target, description = "The page", timeout = 5000 } = options;
  const settling = "data-settling";
  let waitingFor = "layout and a non-empty document title";
  let observer: MutationObserver | undefined;
  let frame = 0;

  function ready(): boolean {
    return (
      document.readyState !== "loading" &&
      document.querySelector(`[${settling}]`) === null &&
      document.title.trim() !== ""
    );
  }

  function layoutReady(): Promise<void> {
    const check = Promise.withResolvers<void>();
    function inspect(): void {
      if (ready()) {
        observer?.disconnect();
        document.removeEventListener("readystatechange", inspect);
        check.resolve();
      }
    }
    observer = new MutationObserver(inspect);
    observer.observe(document, {
      attributeFilter: [settling],
      characterData: true,
      childList: true,
      subtree: true,
    });
    document.addEventListener("readystatechange", inspect, {
      signal: lifetime.signal,
    });
    inspect();
    return check.promise;
  }

  function running(): Animation[] {
    let animations = document.getAnimations();
    if (target instanceof Element) {
      animations = target.getAnimations({ subtree: true });
    }
    return animations.filter((animation) => {
      const end = animation.effect?.getComputedTiming().endTime;
      return (
        typeof end === "number" &&
        Number.isFinite(end) &&
        animation.playState !== "paused" &&
        (animation.pending || animation.playState === "running")
      );
    });
  }

  function name(animation: Animation): string {
    if (animation instanceof CSSAnimation) {
      return animation.animationName;
    }
    if (animation instanceof CSSTransition) {
      return `transition of ${animation.transitionProperty}`;
    }
    return animation.id || "an unnamed animation";
  }

  const lifetime = new AbortController();

  // WebKit can start a transition after the first rendering update and
  // apply its end style after its finished promise resolves. Require two
  // quiet rendering updates, restarting when another animation appears.
  const quietFrameLimit = 4;
  async function finish(previousQuietFrames: number): Promise<void> {
    if (lifetime.signal.aborted) {
      return;
    }
    let quietFrames = previousQuietFrames;
    if (target === undefined) {
      // Next can remove <title> and add it in a later mutation during a
      // client navigation. Check again after rendering the new route.
      if (!ready()) {
        quietFrames = 0;
        waitingFor = "layout and a non-empty document title";
        await layoutReady();
      }
      waitingFor = "fonts";
      await document.fonts.ready;
    }
    waitingFor = "animations and a rendering update";
    const moving = running();
    let quiet = 0;
    if (moving.length > 0) {
      await Promise.allSettled(moving.map(({ finished }) => finished));
    } else if (quietFrames === quietFrameLimit) {
      // A style read can start another font load or follow a metadata update.
      if (
        target === undefined &&
        (!ready() || document.fonts.status !== "loaded")
      ) {
        await finish(0);
      }
      return;
    } else {
      quiet = quietFrames + 1;
    }
    if (!lifetime.signal.aborted) {
      await new Promise<void>((resolve) => {
        frame = requestAnimationFrame(() => resolve());
      });
      await finish(quiet);
    }
  }

  const deadline = Promise.withResolvers<never>();
  const timer = setTimeout(() => {
    const names = running().map(name);
    if (names.length > 0) {
      deadline.reject(
        new Error(`${description} is still animating: ${names.join(", ")}`),
      );
    } else {
      deadline.reject(
        new Error(
          `${description} never settled while waiting for ${waitingFor}`,
        ),
      );
    }
  }, timeout);
  try {
    await Promise.race([finish(0), deadline.promise]);
  } finally {
    clearTimeout(timer);
    lifetime.abort();
    observer?.disconnect();
    cancelAnimationFrame(frame);
  }
}

// Use for a state the page cannot signal, such as painted mask pixels. Each
// attempt may be asynchronous. The caller supplies a limit below its test timeout.
async function waitForCondition(
  name: string,
  condition: () => boolean | Promise<boolean>,
  limit: number,
): Promise<void> {
  if (!Number.isFinite(limit) || limit <= 0) {
    throw new Error("A readiness condition needs a finite positive limit");
  }
  let expired = false;
  const deadline = Promise.withResolvers<never>();
  const timer = setTimeout(() => {
    expired = true;
    deadline.reject(new Error(`${name} never appeared within ${limit} ms`));
  }, limit);
  async function observe(): Promise<void> {
    if (!(expired || (await condition()))) {
      await nextRenderingUpdate();
      await observe();
    }
  }
  try {
    await Promise.race([observe(), deadline.promise]);
  } finally {
    clearTimeout(timer);
  }
}

export { nextRenderingUpdate, settle, waitForCondition };
