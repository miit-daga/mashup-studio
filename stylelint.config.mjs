/** @type {import('stylelint').Config} */
export default {
  extends: ["stylelint-config-standard"],
  reportNeedlessDisables: true,
  reportInvalidScopeDisables: true,
  reportDescriptionlessDisables: true,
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
};
