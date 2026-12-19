import react from "@eslint-react/eslint-plugin";
import next from "@next/eslint-plugin-next";
import vitest from "@vitest/eslint-plugin";
import { defineConfig, globalIgnores } from "eslint/config";
import jestDom from "eslint-plugin-jest-dom";
import node from "eslint-plugin-n";
import playwright from "eslint-plugin-playwright";
import reactHooks from "eslint-plugin-react-hooks";
import storybook from "eslint-plugin-storybook";
import testingLibrary from "eslint-plugin-testing-library";
import tseslint from "typescript-eslint";
import { browserTestBoundaryRule, webLayerRule } from "./lint/web-layers.mjs";

const WEB_SOURCES = ["apps/web/**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"];
const PLAYWRIGHT_FIXTURES =
  /^.*\/playwright\/(?:accessibility-|request-)?fixtures\.ts$/u;
const VITEST_BROWSER_MODULE =
  /^(?:vitest\/browser|vitest-browser-react|@vitest\/browser(?:\/.+)?|.*\/stable\/browser\.ts)$/u;

// ESLint's file globs cannot inspect imports. Gate the rule visitors using
// the parsed module so identically named APIs in other files are unaffected.
function rulesForImports(plugin, matchesImport) {
  return {
    ...plugin,
    rules: Object.fromEntries(
      Object.entries(plugin.rules).map(([name, rule]) => [
        name,
        {
          ...rule,
          create(context) {
            const usesApi = context.sourceCode.ast.body.some(
              (statement) =>
                statement.type === "ImportDeclaration" &&
                matchesImport(statement.source.value),
            );
            if (usesApi) {
              return rule.create(context);
            }
            return {};
          },
        },
      ]),
    ),
  };
}

const playwrightByImport = rulesForImports(
  playwright,
  (source) => source === "@playwright/test" || PLAYWRIGHT_FIXTURES.test(source),
);
const jestDomByImport = rulesForImports(jestDom, (source) =>
  VITEST_BROWSER_MODULE.test(source),
);

// Helper modules can assert outcomes and use test.step without declaring tests.
const playwrightSpecRuleNames = new Set([
  "expect-expect",
  "max-expects",
  "max-nested-describe",
  "no-commented-out-tests",
  "no-conditional-in-test",
  "no-duplicate-hooks",
  "no-duplicate-slow",
  "no-export",
  "no-focused-test",
  "no-hooks",
  "no-identical-title",
  "no-skipped-test",
  "no-slowed-test",
  "no-standalone-expect",
  "no-test-return-statement",
  "prefer-ending-with-an-expect",
  "prefer-hooks-in-order",
  "prefer-hooks-on-top",
  "prefer-lowercase-title",
  "require-annotation-reason",
  "require-hook",
  "require-top-level-describe",
  "valid-describe-callback",
  "valid-test-tags",
  "valid-title",
]);

// Tags are optional cross-suite selectors. Check their format when present.
const playwrightRuleEntries = Object.entries(playwright.rules).filter(
  ([name, rule]) => !rule.meta.deprecated && name !== "require-tags",
);
function playwrightRules(forSpecs) {
  return Object.fromEntries(
    playwrightRuleEntries
      .filter(([name]) => playwrightSpecRuleNames.has(name) === forSpecs)
      .map(([name]) => [`playwright/${name}`, "error"]),
  );
}

function asErrors(rules) {
  return Object.fromEntries(
    Object.entries(rules).map(([name, rule]) => {
      const [severity, ...options] = [rule].flat();
      if (severity === "warn" || severity === 1) {
        return [name, ["error", ...options]];
      }
      return [name, rule];
    }),
  );
}

const templateExpressions = {
  allow: [],
  allowAny: false,
  allowBoolean: false,
  allowNever: false,
  allowNullish: false,
  allowNumber: true,
  allowRegExp: false,
};

export default defineConfig(
  globalIgnores([
    "**/.next/",
    "**/.vercel/",
    "**/.test-scratch/",
    "**/.vitest/",
    "**/coverage/",
    "**/next-env.d.ts",
    "**/out/",
    "**/playwright-report/",
    "**/playwright-runs/",
    "**/test-results/",
    "apps/web/build/",
  ]),
  {
    linterOptions: {
      noInlineConfig: true,
      reportUnusedDisableDirectives: "error",
    },
  },
  {
    files: ["**/*.{ts,tsx,mts,cts}"],
    extends: [
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
    ],
    rules: {
      // Numbers have a defined string representation.
      "@typescript-eslint/restrict-template-expressions": [
        "error",
        templateExpressions,
      ],
    },
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    files: ["apps/web/src/shared/presentation/copy/**/*.ts"],
    rules: {
      // Copy uses the shared Intl formatter for counts.
      "@typescript-eslint/restrict-template-expressions": [
        "error",
        { ...templateExpressions, allowNumber: false },
      ],
    },
  },
  {
    plugins: {
      "web-architecture": {
        rules: {
          "browser-tests": browserTestBoundaryRule(),
          layers: webLayerRule(),
        },
      },
    },
  },
  {
    files: ["apps/web/src/**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"],
    rules: { "web-architecture/layers": "error" },
  },
  ...storybook.configs["flat/recommended"].map((config) => {
    if (config.name === "storybook:recommended:main-rules") {
      return {
        ...config,
        files: ["apps/web/.storybook/main.@(js|cjs|mjs|ts)"],
        rules: asErrors(config.rules ?? {}),
      };
    }
    if (config.name === "storybook:recommended:stories-rules") {
      return {
        ...config,
        files: ["apps/web/stories/**/*.stories.@(ts|tsx|js|jsx|mjs|cjs)"],
        rules: asErrors(config.rules ?? {}),
      };
    }
    return config;
  }),
  {
    files: [
      "apps/web/test/integration/**/*.browser.test.tsx",
      "apps/web/vitest.browser-frame-setup.ts",
      "apps/web/vitest.browser-setup.ts",
    ],
    rules: { "web-architecture/browser-tests": "error" },
  },
  {
    files: ["apps/web/src/**/*.{ts,tsx}"],
    extends: [next.configs["core-web-vitals"]],
    settings: { next: { rootDir: "apps/web/" } },
    rules: asErrors(next.configs["core-web-vitals"].rules),
  },
  {
    files: ["apps/web/**/*.{ts,tsx,mts}"],
    extends: [reactHooks.configs.flat["recommended-latest"]],
    rules: asErrors(reactHooks.configs.flat["recommended-latest"].rules),
  },
  {
    files: ["apps/web/**/*.{ts,tsx,mts}"],
    extends: [react.configs["all-type-checked"]],
    rules: asErrors(react.configs["all-type-checked"].rules),
  },
  {
    files: WEB_SOURCES,
    plugins: { playwright: playwrightByImport },
    rules: {
      ...playwrightRules(false),
      // Biome's useValidTestTitle requires a literal or template. The
      // parameterized tests and configurable Lighthouse samples need distinct
      // titles. apps/web/README.md#run-lighthouse
      "playwright/no-template-literal-title": "off",
      // A failed readiness assertion must stop dependent actions. Soft
      // assertions can collect independent Lighthouse findings. The rule has no
      // options for this distinction. docs/project-practices-tests.md#stable-reads
      "playwright/require-soft-assertions": "off",
    },
  },
  {
    // The runner discovers test declarations in specs. Helper modules use
    // Playwright without declaring suites or standalone tests.
    files: ["apps/web/**/*.spec.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"],
    rules: {
      ...playwrightRules(true),
      // Use case conventions require checking each promised outcome. This
      // rule counts assertion calls, even when they prove one outcome.
      // apps/web/use-cases/README.md#conventions
      "playwright/max-expects": "off",
      // The Playwright kits use expect… for helpers that assert an outcome.
      "playwright/prefer-ending-with-an-expect": [
        "error",
        { assertFunctionPatterns: ["^expect[A-Z]"] },
      ],
    },
  },
  {
    files: [
      "apps/**/*.{test,bench}.{ts,tsx,mts}",
      "apps/web/vitest.*setup.{ts,mts}",
    ],
    extends: [vitest.configs.all],
    settings: { vitest: { typecheck: true } },
    rules: {
      ...asErrors(vitest.configs.all.rules),
      // Vitest accepts an optional diagnostic message as its second argument.
      "vitest/valid-expect": ["error", { maxArgs: 2 }],
      // docs/project-practices-tests.md#product-test-categories permits supporting
      // assertions across categories when they establish one primary outcome.
      // A Zotero sync test checks the reference, its notes, and its checkmarks together.
      "vitest/max-expects": "off",
      // docs/project-practices-tests.md#mock-setup uses beforeEach for per-test
      // setup. The browser and server setup files also register lane-wide hooks.
      "vitest/no-hooks": "off",
      // docs/project-practices.md#patterns-the-rules-force names suites for behavior
      // or commands. The rule also flags product copy calls with a fixture name.
      "vitest/prefer-describe-function-title": "off",
      // Extended test fixtures already import test from their kit. Importing the
      // Vitest base test would drop their fixtures.
      // TODO: Enable this rule once the pinned version includes the import-binding fix.
      // https://github.com/vitest-dev/eslint-plugin-vitest/pull/977
      "vitest/prefer-importing-vitest-globals": "off",
      // Suite titles name their subject and can begin with a glossary name.
      "vitest/prefer-lowercase-title": ["error", { ignore: ["describe"] }],
      // Callbacks may never run and loops may have no rows. Use a runtime
      // assertion-presence check there. The typed promise checks, awaited
      // browser assertions, useExpect, and no-conditional-in-test cover direct
      // assertions, including when the test awaits setup or its subject.
      "vitest/prefer-expect-assertions": [
        "error",
        {
          onlyFunctionsWithExpectInCallback: true,
          onlyFunctionsWithExpectInLoop: true,
        },
      ],
    },
  },
  {
    files: [
      "apps/web/vitest.browser-frame-setup.ts",
      "apps/web/vitest.browser-setup.ts",
      "apps/web/vitest.server-setup.ts",
    ],
    rules: {
      // These Vitest setup files register hooks for every test file in their lane.
      "vitest/require-top-level-describe": "off",
    },
  },
  {
    files: ["apps/web/test/**/*.{ts,tsx,mts}"],
    extends: [testingLibrary.configs["flat/react"]],
    settings: {
      // Vitest Browser and Playwright have their own locator and render APIs.
      // Recognize Testing Library through its imports and built-in API names.
      "testing-library/utils-module": "off",
      "testing-library/custom-renders": "off",
      "testing-library/custom-queries": "off",
    },
    rules: asErrors(testingLibrary.configs["flat/react"].rules),
  },
  {
    // Vitest Browser uses Vitest's retryable fork of the jest-dom matchers.
    files: WEB_SOURCES,
    plugins: { "jest-dom": jestDomByImport },
    rules: asErrors(jestDom.configs["flat/all"].rules),
  },
  {
    files: [
      "eslint.config.mjs",
      "scripts/**/*.{ts,mts}",
      "apps/web/scripts/**/*.{ts,mts}",
      "apps/web/*.config.{ts,mts}",
      "apps/loc-history/src/**/*.ts",
      "apps/loc-history/*.config.mts",
    ],
    extends: [node.configs["flat/all"]],
    settings: { node: { version: "^24.10.0" } },
    rules: {
      // Explicit imports identify the Node process and timers used by scripts.
      "n/prefer-global/process": ["error", "never"],
      "n/prefer-global/timers": ["error", "never"],
      // The scripts use Node 24 APIs such as import.meta.main and node:sqlite.
      "n/no-unsupported-features/node-builtins": [
        "error",
        { allowExperimental: true },
      ],
    },
  },
  {
    // Biome 2.5.15 owns these checks. Keep separate implementations where
    // coverage differs, including the typed promise checks from #1407.
    rules: {
      "@eslint-react/dom-no-dangerously-set-innerhtml": "off", // noDangerouslySetInnerHtml
      "@eslint-react/dom-no-dangerously-set-innerhtml-with-children": "off", // noDangerouslySetInnerHtmlWithChildren
      "@eslint-react/dom-no-missing-button-type": "off", // useButtonType
      "@eslint-react/dom-no-missing-iframe-sandbox": "off", // useIframeSandbox
      "@eslint-react/dom-no-render-return-value": "off", // noRenderReturnValue
      "@eslint-react/dom-no-script-url": "off", // noScriptUrl
      "@eslint-react/dom-no-unknown-property": "off", // noUnknownAttribute
      "@eslint-react/dom-no-unsafe-iframe-sandbox": "off", // noUnsafeIframeSandbox
      "@eslint-react/dom-no-void-elements-with-children": "off", // noVoidElementsWithChildren
      "@eslint-react/error-boundaries": "off", // useReactCompiler
      "@eslint-react/exhaustive-deps": "off", // useExhaustiveDependencies
      "@eslint-react/globals": "off", // useReactCompiler
      "@eslint-react/immutability": "off", // useReactCompiler
      "@eslint-react/jsx-no-children-prop": "off", // noChildrenProp
      "@eslint-react/jsx-no-comment-textnodes": "off", // noCommentText
      "@eslint-react/jsx-no-leaked-dollar": "off", // noJsxLeakedDollar
      "@eslint-react/jsx-no-namespace": "off", // noJsxNamespace
      "@eslint-react/jsx-no-useless-fragment": "off", // noUselessFragments
      "@eslint-react/naming-convention-context-name": "off", // useReactNamingConvention
      "@eslint-react/naming-convention-id-name": "off", // useReactNamingConvention
      "@eslint-react/naming-convention-ref-name": "off", // useReactNamingConvention
      "@eslint-react/no-array-index-key": "off", // noArrayIndexKey
      "@eslint-react/no-forward-ref": "off", // noReactForwardRef
      "@eslint-react/no-missing-key": "off", // useJsxKeyInIterable
      "@eslint-react/no-nested-component-definitions": "off", // noNestedComponentDefinitions
      "@eslint-react/purity": "off", // useReactCompiler
      "@eslint-react/refs": "off", // useReactCompiler
      "@eslint-react/rsc-function-definition": "off", // useReactAsyncServerFunction
      "@eslint-react/rules-of-hooks": "off", // useHookAtTopLevel
      "@eslint-react/set-state-in-effect": "off", // useReactCompiler
      "@eslint-react/set-state-in-render": "off", // useReactCompiler
      "@eslint-react/static-components": "off", // useReactCompiler
      "@eslint-react/use-memo": "off", // useReactCompiler
      "@next/next/google-font-display": "off", // useGoogleFontDisplay
      "@next/next/google-font-preconnect": "off", // useGoogleFontPreconnect
      "@next/next/inline-script-id": "off", // useInlineScriptId
      "@next/next/no-async-client-component": "off", // noNextAsyncClientComponent
      "@next/next/no-before-interactive-script-outside-document": "off", // noBeforeInteractiveScriptOutsideDocument
      "@next/next/no-document-import-in-page": "off", // noDocumentImportInPage
      "@next/next/no-head-element": "off", // noHeadElement
      "@next/next/no-head-import-in-document": "off", // noHeadImportInDocument
      "@next/next/no-img-element": "off", // noImgElement
      "@next/next/no-sync-scripts": "off", // noSyncScripts
      "@next/next/no-unwanted-polyfillio": "off", // noUnwantedPolyfillio
      "@typescript-eslint/adjacent-overload-signatures": "off", // useAdjacentOverloadSignatures
      "@typescript-eslint/array-type": "off", // useConsistentArrayType
      "@typescript-eslint/consistent-type-definitions": "off", // useConsistentTypeDefinitions
      "@typescript-eslint/dot-notation": "off", // useLiteralKeys
      "@typescript-eslint/no-array-constructor": "off", // useArrayLiterals
      "@typescript-eslint/no-array-delete": "off", // noDelete
      "@typescript-eslint/no-base-to-string": "off", // noBaseToString
      "@typescript-eslint/no-duplicate-enum-values": "off", // noDuplicateEnumValues
      "@typescript-eslint/no-empty-function": "off", // noEmptyBlockStatements
      "@typescript-eslint/no-explicit-any": "off", // noExplicitAny
      "@typescript-eslint/no-extra-non-null-assertion": "off", // noExtraNonNullAssertion
      "@typescript-eslint/no-extraneous-class": "off", // noStaticOnlyClass
      "@typescript-eslint/no-implied-eval": "off", // noImpliedEval
      "@typescript-eslint/no-inferrable-types": "off", // noInferrableTypes
      "@typescript-eslint/no-invalid-void-type": "off", // noConfusingVoidType
      "@typescript-eslint/no-meaningless-void-operator": "off", // noMeaninglessVoidOperator
      "@typescript-eslint/no-misused-new": "off", // noMisleadingInstantiator
      "@typescript-eslint/no-mixed-enums": "off", // useConsistentEnumValueType
      "@typescript-eslint/no-namespace": "off", // noNamespace
      "@typescript-eslint/no-non-null-asserted-nullish-coalescing": "off", // noNonNullAssertion
      "@typescript-eslint/no-non-null-asserted-optional-chain": "off", // noNonNullAssertedOptionalChain
      "@typescript-eslint/no-non-null-assertion": "off", // noNonNullAssertion
      "@typescript-eslint/no-require-imports": "off", // noCommonJs
      // Biome requires explicit boolean checks where it cannot infer the type,
      // including React guards (useStrictBooleanExpressions, noLeakedRender).
      "@typescript-eslint/no-unnecessary-boolean-literal-compare": "off",
      "@typescript-eslint/no-unnecessary-type-constraint": "off", // noUselessTypeConstraint
      "@typescript-eslint/no-unnecessary-type-conversion": "off", // noUselessTypeConversion
      "@typescript-eslint/no-unsafe-declaration-merging": "off", // noUnsafeDeclarationMerging
      "@typescript-eslint/no-unsafe-function-type": "off", // noBannedTypes
      "@typescript-eslint/no-unused-vars": "off", // noUnusedVariables
      "@typescript-eslint/no-useless-constructor": "off", // noUselessConstructor
      "@typescript-eslint/no-wrapper-object-types": "off", // noBannedTypes
      "@typescript-eslint/prefer-as-const": "off", // useAsConstAssertion
      "@typescript-eslint/prefer-find": "off", // useArrayFind
      "@typescript-eslint/prefer-for-of": "off", // useForOf
      "@typescript-eslint/prefer-function-type": "off", // useShorthandFunctionType
      "@typescript-eslint/prefer-literal-enum-member": "off", // useLiteralEnumMembers
      "@typescript-eslint/prefer-namespace-keyword": "off", // useNamespaceKeyword
      "@typescript-eslint/prefer-optional-chain": "off", // useOptionalChain
      "@typescript-eslint/prefer-regexp-exec": "off", // useRegexpExec
      "@typescript-eslint/require-await": "off", // useAwait
      "@typescript-eslint/restrict-plus-operands": "off", // noUnsafePlusOperands
      "@typescript-eslint/unified-signatures": "off", // useUnifiedTypeSignatures
      "n/prefer-node-protocol": "off", // useNodejsImportProtocol
      "playwright/expect-expect": "off", // useExpect
      "playwright/missing-playwright-await": "off", // noPlaywrightMissingAwait
      "playwright/no-conditional-expect": "off", // noConditionalExpect
      "playwright/no-duplicate-hooks": "off", // noDuplicateTestHooks
      "playwright/no-element-handle": "off", // noPlaywrightElementHandle
      "playwright/no-eval": "off", // noPlaywrightEval
      "playwright/no-export": "off", // noExportsInTest
      "playwright/no-focused-test": "off", // noFocusedTests
      "playwright/no-force-option": "off", // noPlaywrightForceOption
      "playwright/no-identical-title": "off", // noIdenticalTestTitle
      "playwright/no-networkidle": "off", // noPlaywrightNetworkidle
      "playwright/no-page-pause": "off", // noPlaywrightPagePause
      "playwright/no-skipped-test": "off", // noSkippedTests
      "playwright/no-useless-await": "off", // noPlaywrightUselessAwait
      "playwright/no-wait-for-navigation": "off", // noPlaywrightWaitForNavigation
      "playwright/no-wait-for-selector": "off", // noPlaywrightWaitForSelector
      "playwright/no-wait-for-timeout": "off", // noPlaywrightWaitForTimeout
      "playwright/prefer-hooks-in-order": "off", // useTestHooksInOrder
      "playwright/prefer-hooks-on-top": "off", // useTestHooksOnTop
      "playwright/valid-describe-callback": "off", // usePlaywrightValidDescribeCallback
      "playwright/valid-title": "off", // useValidTestTitle
      "react-hooks/error-boundaries": "off", // useReactCompiler
      "react-hooks/exhaustive-deps": "off", // useExhaustiveDependencies
      "react-hooks/globals": "off", // useReactCompiler
      "react-hooks/immutability": "off", // useReactCompiler
      "react-hooks/incompatible-library": "off", // useReactCompiler
      "react-hooks/preserve-manual-memoization": "off", // useReactCompiler
      "react-hooks/purity": "off", // useReactCompiler
      "react-hooks/refs": "off", // useReactCompiler
      "react-hooks/rules-of-hooks": "off", // useHookAtTopLevel
      "react-hooks/set-state-in-effect": "off", // useReactCompiler
      "react-hooks/set-state-in-render": "off", // useReactCompiler
      "react-hooks/static-components": "off", // useReactCompiler
      "react-hooks/use-memo": "off", // useReactCompiler
      "react-hooks/void-use-memo": "off", // useReactCompiler
      "vitest/consistent-test-it": "off", // useConsistentTestIt
      "vitest/expect-expect": "off", // useExpect
      "vitest/max-nested-describe": "off", // noExcessiveNestedTestSuites
      "vitest/no-conditional-expect": "off", // noConditionalExpect
      "vitest/no-disabled-tests": "off", // noSkippedTests
      "vitest/no-duplicate-hooks": "off", // noDuplicateTestHooks
      "vitest/no-focused-tests": "off", // noFocusedTests
      "vitest/no-identical-title": "off", // noIdenticalTestTitle
      "vitest/no-standalone-expect": "off", // noMisplacedAssertion
      "vitest/prefer-hooks-in-order": "off", // useTestHooksInOrder
      "vitest/prefer-hooks-on-top": "off", // useTestHooksOnTop
      "vitest/valid-title": "off", // useValidTestTitle
    },
  },
  {
    name: "drudgery-downfall/pending-plugin-fixes",
    // Enable each rule when its plugin follow-up clears the measured baseline.
    rules: {
      // hashbang assumes npm bin metadata. The counter system test dispatches
      // its executable fixture through PATH, which needs the interpreter line.
      // https://github.com/eslint-community/eslint-plugin-n/blob/master/docs/rules/hashbang.md#-rule-details
      "n/hashbang": "off",
      // Remaining calls are synchronous module/config loading or serial CLI
      // setup, reads and subprocesses. The stress runner's live I/O is async.
      // docs/project-practices.md#tasks and eslint-plugin-n no-sync introduction.
      "n/no-sync": "off",
      // Reports private mise entry points as published. These packages declare
      // `private: true`, and entry points must finish before import returns.
      // https://github.com/eslint-community/eslint-plugin-n/blob/master/docs/rules/no-top-level-await.md
      "n/no-top-level-await": "off",
      "n/shebang": "off", // Deprecated alias that reports the same fixture (#198).
    },
  },
);
