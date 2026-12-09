/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    { name: "no-circular", severity: "error", from: {}, to: { circular: true } },
    {
      name: "no-orphans",
      severity: "error",
      to: {},
      from: {
        orphan: true,
        pathNot: [
          "\\.d\\.ts$",
          "\\.test\\.tsx?$",
          "test-support/",
          // Entry points: Next.js routes, the service worker, the engine worker (started by
          // URL), and the old page scripts phase 2 still ports from.
          "^src/app/",
          "^src/sw/sw\\.ts$",
          "^src/engine/worker\\.ts$",
          "^src/(ui|landing|tools)/main\\.ts$",
          // Third-party components copied in by the shadcn CLI (see CONTRIBUTING.md).
          "^src/components/(liquid-glass|magicui)/",
        ],
      },
    },
    {
      name: "engine-is-pure",
      comment:
        "The audio engine runs in a worker and in Node tests: no DOM, network or storage code",
      severity: "error",
      from: { path: "^src/engine", pathNot: ["\\.test\\.tsx?$", "worker\\.ts$"] },
      to: { path: "^src/(boundary|ui|landing|tools|sw|app|components|content|lib)" },
    },
    {
      name: "ui-through-boundary",
      comment: "The UI reaches the network, decoding and storage only through src/boundary",
      severity: "error",
      from: { path: "^src/(ui|landing|tools)" },
      to: { path: "^src/engine/(analysis|render)/" },
    },
    {
      name: "glass-through-wrappers",
      comment:
        "Pages and components use the site's wrappers in src/components/glass, never Liquid Glass UI directly",
      severity: "error",
      from: { path: "^src/", pathNot: ["^src/components/(glass|liquid-glass)/"] },
      to: { path: "^src/components/liquid-glass/" },
    },
    {
      name: "third-party-stays-third-party",
      comment: "Copied third-party components never import our code (they are replaced on update)",
      severity: "error",
      from: { path: "^src/components/(liquid-glass|magicui)/" },
      to: { path: "^src/", pathNot: ["^src/components/(liquid-glass|magicui)/", "^src/lib/utils"] },
    },
    { name: "not-to-unresolvable", severity: "error", from: {}, to: { couldNotResolve: true } },
    {
      name: "not-to-dev-dep",
      severity: "error",
      from: {
        path: "^src",
        pathNot: ["\\.test\\.tsx?$", "test-support/"],
      },
      to: { dependencyTypes: ["npm-dev"], dependencyTypesNot: ["type-only"] },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default", "types"],
    },
  },
};
