/** @type {import('stylelint').Config} */
export default {
  extends: ["stylelint-config-standard"],
  reportNeedlessDisables: true,
  reportInvalidScopeDisables: true,
  reportDescriptionlessDisables: true,
  ignoreFiles: ["src/components/liquid-glass/**", "src/components/magicui/**"],
  rules: {
    "max-nesting-depth": 3,
    "selector-max-compound-selectors": 3,
    "selector-max-specificity": "0,3,0",
    "selector-max-id": 0,
    "selector-max-universal": 1,
    "declaration-no-important": true,
    "color-named": "never",
    "no-duplicate-selectors": true,
    "declaration-block-no-duplicate-properties": true,
  },
  overrides: [
    {
      // Tailwind CSS v4 syntax: its at-rules, `@import "tailwindcss"`, and theme variables
      // whose modifiers use a double dash (--text-lead--line-height).
      files: ["src/**/*.css"],
      rules: {
        "at-rule-no-unknown": [
          true,
          { ignoreAtRules: ["theme", "utility", "custom-variant", "variant", "apply", "source"] },
        ],
        "import-notation": "string",
        "custom-property-pattern": "^[a-z][a-z0-9]*(--?[a-z0-9]+)*$",
      },
    },
  ],
};
