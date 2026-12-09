/**
 * Type-checks the project with tsconfig.json's strict settings and fails on any error in our
 * own code. The third-party components copied in by the shadcn CLI (THIRD_PARTY) are written for
 * plain `strict`; `next build` checks them with tsconfig.build.json, so their errors under our
 * extra flags are counted here but never fail the gate. Errors are reported in the file where
 * they occur, so an error in our code caused by a third-party type still fails.
 *
 *   node scripts/typecheck.ts
 */
import ts from "typescript";

const THIRD_PARTY = ["/src/components/liquid-glass/", "/src/components/magicui/"];

const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};

const configPath = ts.findConfigFile(
  process.cwd(),
  (path) => ts.sys.fileExists(path),
  "tsconfig.json",
);
if (configPath === undefined) fail("tsconfig.json not found");
const config = ts.getParsedCommandLineOfConfigFile(configPath ?? "", undefined, {
  ...ts.sys,
  onUnRecoverableConfigFileDiagnostic: (diagnostic) => {
    fail(ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"));
  },
});
if (config === undefined) fail("tsconfig.json could not be read");

const program = ts.createProgram({
  rootNames: config?.fileNames ?? [],
  options: config?.options ?? {},
});
const all = ts.getPreEmitDiagnostics(program);
const isThirdParty = (diagnostic: ts.Diagnostic): boolean =>
  THIRD_PARTY.some((dir) => diagnostic.file?.fileName.includes(dir) === true);
const ours = all.filter((diagnostic) => !isThirdParty(diagnostic));

const host: ts.FormatDiagnosticsHost = {
  getCanonicalFileName: (name) => name,
  getCurrentDirectory: () => process.cwd(),
  getNewLine: () => "\n",
};
if (ours.length > 0) {
  console.error(ts.formatDiagnosticsWithColorAndContext(ours, host));
  fail(`${String(ours.length)} type errors in our code.`);
}
console.log(
  `Types OK (${String(all.length - ours.length)} findings in third-party components not counted).`,
);
