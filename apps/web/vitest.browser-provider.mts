// The browser projects' provider: Playwright, launching Chromium, WebKit and
// Firefox on the host. In a Docker browser server, each WebKit
// page process grew to about 1 GB at 80% CPU in Docker's virtual machine,
// tests that take half a second on the host ran past the 15 s test timeout,
// and the whole browser suite took 773 s rather than 47 s (2026-10-29).
//
// It changes three things in Vitest's Playwright provider.
//
// First, WebKit paints with Skia's CPU rasterizer, since with no GPU each
// animation frame waits seconds on software OpenGL to paint the themed page
// (scripts/test-env/webkit-cpu-rendering.mts, #1263).
//
// Second, when a test file's vi.mock module fails to resolve, that provider
// rejects inside a Playwright route handler, where nothing catches it, and
// Vitest exits on the unhandled rejection: the run stops with no summary and
// no report, and the mock's error is never printed. A factory that throws
// does this, and so does any mock still loading when Vitest closes a frozen
// page's connection. Here the project's logger prints such a mock's error,
// and the mock resolves to no exports. The page then imports the module's
// mock source, which fails, so only that test file fails, and the run goes
// on to its summary.
//
// Third, each Firefox page gets a browser of its own. Firefox's parent
// process keeps one mouse capture and one pointer capture for all its pages,
// so while one test page holds the mouse button down, another page's clicks,
// hovers and drags go to the first page. With two Firefox pages at once, a
// drag got another page's pointer moves in 4 of 1,500 tries and dropped in the
// wrong place, and tooltips under a hover never opened. In a browser of its
// own, the same drag landed 1,500 of 1,500 times beside a full Firefox run
// (#1466).
import {
  PlaywrightBrowserProvider,
  type PlaywrightProviderOptions,
  playwright,
} from "@vitest/browser-playwright";
import type {
  BrowserCommandContext,
  BrowserModuleMocker,
  BrowserProvider,
  BrowserProviderCloseOptions,
  BrowserProviderOption,
  TestProject,
} from "vitest/node";
import { cpuRenderingEnvironment } from "./scripts/test-env/webkit-cpu-rendering.mts";

type MockedModule = Parameters<BrowserModuleMocker["register"]>[1];

// The mock, whose factory's failure the project's logger prints, and which
// then resolves to no exports.
function withoutRejectedFactory(
  module: MockedModule,
  logger: TestProject["vitest"]["logger"],
): MockedModule {
  if (module.type !== "manual") {
    return module;
  }
  const resolve = module.resolve.bind(module);
  module.resolve = async (): Promise<unknown> => {
    try {
      return await resolve();
    } catch (error) {
      logger.error(
        `vi.mock("${module.raw}") failed to resolve, so its test file fails to import the mock. The mock's error:`,
      );
      logger.printError(error, { fullStack: true });
      return {};
    }
  };
  return module;
}

// The session's entry in one of the provider's maps, which its openPage set.
function opened<Value>(map: Map<string, Value>, sessionId: string): Value {
  const value = map.get(sessionId);
  if (value === undefined) {
    throw new Error(`The provider opened no page for session ${sessionId}`);
  }
  return value;
}

// Opens each of instance's pages in a browser of its own, which launch
// starts, and closes those browsers with instance. Vitest runs test file
// after test file in each page, so this launches a browser per open page, not
// per file.
function withBrowserPerPage(
  instance: PlaywrightBrowserProvider,
  launch: () => BrowserProvider,
): void {
  const browsers = new Map<string, PlaywrightBrowserProvider>();
  const closeInstance = instance.close.bind(instance);
  instance.openPage = async (
    sessionId: string,
    url: string,
    options: { parallel: boolean },
  ): Promise<void> => {
    let own = browsers.get(sessionId);
    if (own === undefined) {
      const launched = launch();
      if (!(launched instanceof PlaywrightBrowserProvider)) {
        throw new TypeError("Firefox's browsers need Playwright's provider");
      }
      own = launched;
      browsers.set(sessionId, own);
    }
    await own.openPage(sessionId, url, options);
    instance.contexts.set(sessionId, opened(own.contexts, sessionId));
    instance.pages.set(sessionId, opened(own.pages, sessionId));
  };
  instance.close = async (
    options?: BrowserProviderCloseOptions,
  ): Promise<void> => {
    await closeInstance(options);
    const closing = Array.from(browsers.values(), (own) => own.close());
    browsers.clear();
    await Promise.all(closing);
  };
}

// A browser command: whether a page the provider opens now shares a browser
// with the test's page. It closes the new page, and the new page's browser
// when that is the new page's own.
async function sharesBrowserWithNewPage(
  context: BrowserCommandContext,
): Promise<boolean> {
  const { provider, sessionId } = context;
  if (!(provider instanceof PlaywrightBrowserProvider)) {
    throw new TypeError("The browser projects use Playwright's provider");
  }
  const other = `${sessionId}-other`;
  await provider.openPage(other, "about:blank", { parallel: true });
  const page = opened(provider.pages, other);
  const browser = page.context().browser();
  const shared = browser === context.page.context().browser();
  provider.pages.delete(other);
  provider.contexts.delete(other);
  await page.context().close();
  if (!shared) {
    await browser?.close();
  }
  return shared;
}

// Playwright's provider, for options, whose browsers paint on the CPU and
// whose mocks never stop the run, and whose Firefox pages each have a
// browser. A browser launched with env sees only env, so it keeps this
// process's environment too.
function playwrightProvider(
  options: PlaywrightProviderOptions = {},
): BrowserProviderOption<PlaywrightProviderOptions> {
  const provider = playwright({
    ...options,
    launchOptions: {
      ...options.launchOptions,
      env: {
        ...cpuRenderingEnvironment(),
        ...options.launchOptions?.env,
      },
    },
  });
  return {
    ...provider,
    providerFactory(project: TestProject): BrowserProvider {
      const instance = provider.providerFactory(project);
      if (
        project.config.browser.name === "firefox" &&
        instance instanceof PlaywrightBrowserProvider
      ) {
        withBrowserPerPage(instance, () => provider.providerFactory(project));
      }
      const { mocker } = instance;
      if (mocker !== undefined) {
        instance.mocker = {
          ...mocker,
          register: (sessionId: string, module: MockedModule): Promise<void> =>
            mocker.register(
              sessionId,
              withoutRejectedFactory(module, project.vitest.logger),
            ),
        };
      }
      return instance;
    },
  };
}

export { playwrightProvider, sharesBrowserWithNewPage };
