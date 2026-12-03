interface SettleOptions {
  readonly target?: Element | Document;
  readonly description?: string;
  // The verb normally waits within the test runner’s deadline.
  readonly timeout?: number;
}

// Waits through a paint, including engines that apply styles after the first
// animation frame callback.
async function nextRenderingUpdate(): Promise<number> {
  return await new Promise<number>((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        resolve(performance.now());
      });
    });
  });
}

// Waits for the site's layout and every finite animation to settle. Supplying
// a target limits the wait to its animations, for component browser tests.
// This function can also run as a serialized Playwright page callback.
async function settle(options: SettleOptions = {}): Promise<void> {
  const { target, description = "The page", timeout } = options;
  const settling = "data-settling";
  let waitingFor = "layout";
  let moving: Animation[] = [];
  let observer: MutationObserver | undefined;
  let frame = 0;

  function ready(): boolean {
    return (
      document.readyState !== "loading" &&
      document.querySelector(`[${settling}]`) === null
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
      childList: true,
      subtree: true,
    });
    document.addEventListener("readystatechange", inspect, {
      signal: lifetime.signal,
    });
    inspect();
    return check.promise;
  }

  function progressing(animation: Animation): boolean {
    return (
      animation.playbackRate !== 0 &&
      animation.playState !== "paused" &&
      (animation.pending || animation.playState === "running")
    );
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
        progressing(animation)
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

  async function waitForAnimations(): Promise<void> {
    if (moving.length > 0 && !lifetime.signal.aborted) {
      await render();
      moving = moving.filter(progressing);
      await waitForAnimations();
    }
  }

  async function render(): Promise<void> {
    if (lifetime.signal.aborted) {
      return;
    }
    await new Promise<void>((resolve) => {
      frame = requestAnimationFrame(() => {
        resolve();
      });
    });
  }

  // WebKit can start a transition after the first rendering update and
  // apply its end style after its finished promise resolves. Count quiet
  // rendering updates, restarting when another animation appears.
  const quietFrameLimit = 4;
  async function finish(previousQuietFrames: number): Promise<void> {
    if (lifetime.signal.aborted) {
      return;
    }
    let quietFrames = previousQuietFrames;
    if (target === undefined) {
      if (!ready()) {
        quietFrames = 0;
        waitingFor = "layout";
        await layoutReady();
      }
      waitingFor = "fonts";
      await document.fonts.ready;
    }
    waitingFor = "animations and a rendering update";
    moving = running();
    let quiet = 0;
    if (moving.length > 0) {
      // A captured finished promise can stay pending if playback stops.
      await waitForAnimations();
    } else if (quietFrames === quietFrameLimit) {
      // A style read can start another font load.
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
    await render();
    await finish(quiet);
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    if (timeout === undefined) {
      await finish(0);
      return;
    }
    const deadline = Promise.withResolvers<never>();
    timer = setTimeout(() => {
      const names = moving.map(name);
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
  nextSample: () => Promise<unknown> = nextRenderingUpdate,
): Promise<void> {
  if (!Number.isFinite(limit) || limit <= 0) {
    throw new Error("A readiness condition needs a finite positive limit");
  }
  let expired = false;
  const deadline = Promise.withResolvers<never>();
  const timer = setTimeout(() => {
    expired = true;
    deadline.reject(
      new Error(`${name} never appeared within ${limit.toString(10)} ms`),
    );
  }, limit);
  async function observe(): Promise<void> {
    if (!(expired || (await condition()))) {
      await nextSample();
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
