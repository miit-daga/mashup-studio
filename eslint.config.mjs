// @ts-check
import js from "@eslint/js";
import comments from "@eslint-community/eslint-plugin-eslint-comments/configs";
import nextPlugin from "@next/eslint-plugin-next";
import { defineConfig } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import sonarjs from "eslint-plugin-sonarjs";
import tseslint from "typescript-eslint";

// `unknown` is allowed only on a caught error. Everywhere else raw input goes straight into a zod parse.
const CATCH_PARAM = [
  "CatchClause > Identifier > TSTypeAnnotation > TSUnknownKeyword",
  "CallExpression[callee.property.name='catch'] > :function > Identifier > TSTypeAnnotation > TSUnknownKeyword",
  "CallExpression[callee.property.name='then'] > :function:nth-child(2) > Identifier > TSTypeAnnotation > TSUnknownKeyword",
];
const noUnknown = {
  selector: `TSUnknownKeyword:not(${CATCH_PARAM.join(", ")})`,
  message: "No `unknown`. Pass raw input straight into a schema parse in src/boundary.",
};
const noHandRolledRetry = {
  selector:
    ":matches(ForStatement, ForOfStatement, ForInStatement, WhileStatement, DoWhileStatement) CallExpression[callee.name='setTimeout']",
  message: "Poll through src/boundary/poll.ts, not a timer inside a loop.",
};
const viaHttp = "Call services through src/boundary/http.ts.";
const viaLog = "Report through src/boundary/log.ts.";

export default defineConfig(
  {
    ignores: [
      ".next/**",
      "next-env.d.ts",
      "public/**",
      "coverage/**",
      "reports/**",
      ".stryker-tmp/**",
      "tools/**",
      ".venv/**",
      // Local tool folders, including extra git worktrees with their own installs.
      ".claude/**",
      // Third-party components copied in by the shadcn CLI (see CONTRIBUTING.md).
      "src/components/liquid-glass/**",
      "src/components/magicui/**",
    ],
  },
  { linterOptions: { reportUnusedDisableDirectives: "error", reportUnusedInlineConfigs: "error" } },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  sonarjs.configs.recommended,
  comments.recommended,
  reactHooks.configs.flat["recommended-latest"],
  nextPlugin.configs["core-web-vitals"],
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      complexity: ["error", { max: 21 }],
      "sonarjs/cognitive-complexity": ["error", 21],
      "max-lines": ["error", { max: 499, skipBlankLines: false, skipComments: false }],
      "max-lines-per-function": ["error", { max: 60, skipBlankLines: true, skipComments: true }],
      "max-params": ["error", { max: 5 }],
      "max-depth": ["error", { max: 3 }],
      "max-nested-callbacks": ["error", { max: 3 }],
      "sonarjs/expression-complexity": ["error", { max: 3 }],
      "@typescript-eslint/no-explicit-any": [
        "error",
        { fixToUnknown: false, ignoreRestArgs: false },
      ],
      "no-restricted-syntax": ["error", noUnknown, noHandRolledRetry],
      "no-restricted-globals": ["error", { name: "fetch", message: viaHttp }],
      "no-restricted-properties": [
        "error",
        { object: "globalThis", property: "fetch", message: viaHttp },
        { object: "console", message: viaLog },
      ],
      "@typescript-eslint/consistent-type-assertions": ["error", { assertionStyle: "never" }],
      "@typescript-eslint/ban-ts-comment": [
        "error",
        { "ts-expect-error": "allow-with-description", minimumDescriptionLength: 10 },
      ],
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      "@typescript-eslint/strict-boolean-expressions": "error",
      "sonarjs/no-commented-code": "error",
      "no-warning-comments": [
        "error",
        { terms: ["todo", "fixme", "hack", "xxx"], location: "anywhere" },
      ],
      "no-console": "error",
      "@eslint-community/eslint-comments/no-unlimited-disable": "error",
      "@eslint-community/eslint-comments/require-description": ["error", { ignore: [] }],
      "@eslint-community/eslint-comments/no-use": [
        "error",
        { allow: ["eslint-disable-next-line"] },
      ],
    },
  },
  {
    // Boundary parsers may take raw input as an `unknown` parameter, nothing else.
    files: ["src/boundary/**/*.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          ...noUnknown,
          selector: `TSUnknownKeyword:not(${[...CATCH_PARAM, ":function > Identifier > TSTypeAnnotation > TSUnknownKeyword"].join(", ")})`,
        },
        noHandRolledRetry,
      ],
    },
  },
  {
    files: ["src/boundary/http.ts"],
    rules: { "no-restricted-globals": "off", "no-restricted-properties": "off" },
  },
  {
    files: ["src/boundary/log.ts"],
    rules: { "no-console": "off", "no-restricted-properties": "off" },
  },
  {
    files: ["scripts/**/*.ts"],
    rules: { "no-console": "off", "no-restricted-properties": "off" },
  },
  {
    files: [
      "**/*.test.ts",
      "**/*.test.tsx",
      "src/**/test-support/**/*.ts",
      "src/**/test-support/**/*.tsx",
    ],
    rules: {
      "max-lines-per-function": "off",
      "max-statements": "off",
      "max-nested-callbacks": ["error", { max: 4 }],
      "no-restricted-syntax": [
        "error",
        noUnknown,
        {
          selector:
            "CallExpression[callee.name=/^(it|test)$/] :matches(IfStatement, SwitchStatement, ForStatement, ForOfStatement, ForInStatement, WhileStatement, ConditionalExpression)",
          message: "No branching or loops in a test. Use it.each or a second test.",
        },
      ],
    },
  },
  { files: ["**/*.mjs", "**/*.cjs"], extends: [tseslint.configs.disableTypeChecked] },
  {
    files: ["**/*.cjs"],
    languageOptions: {
      sourceType: "commonjs",
      globals: { module: "writable", require: "readonly" },
    },
  },
);
