/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    { name: "no-circular", severity: "error", from: {}, to: { circular: true } },
    {
      name: "no-orphans",
      severity: "error",
      to: {},
      from: { orphan: true, pathNot: ["\\.d\\.ts$", "\\.test\\.ts$", "test-support/"] },
    },
    {
      name: "engine-is-pure",
      comment:
        "The audio engine runs in a worker and in Node tests: no DOM, network or storage code",
      severity: "error",
      from: { path: "^web/src/engine", pathNot: ["\\.test\\.ts$", "worker\\.ts$"] },
      to: { path: "^web/src/(boundary|ui|landing|tools|sw)" },
    },
    {
      name: "ui-through-boundary",
      comment: "The UI reaches the network, decoding and storage only through web/src/boundary",
      severity: "error",
      from: { path: "^web/src/(ui|landing|tools)" },
      to: { path: "^web/src/engine/(analysis|render)/" },
    },
    { name: "not-to-unresolvable", severity: "error", from: {}, to: { couldNotResolve: true } },
    {
      name: "not-to-dev-dep",
      severity: "error",
      from: { path: "^web/src", pathNot: ["\\.test\\.ts$", "test-support/"] },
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
