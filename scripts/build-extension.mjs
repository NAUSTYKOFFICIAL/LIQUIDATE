// Copies the app's fill rules into the add-on (as its built-in fallback) and, with --zip, packs the add-on
// into public/liquidate-autofill.zip so Setup can offer it as a download.
import {readFileSync, writeFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
const root = new URL("..", import.meta.url).pathname;
const rules = JSON.parse(readFileSync(root + "public/autofill-rules.json", "utf8"));
writeFileSync(root + "extension/rules.js", `// Built from public/autofill-rules.json by scripts/build-extension.mjs. Don't edit by hand.\nself.LIQ_RULES = ${JSON.stringify(rules)};\n`);
if (process.argv.includes("--zip")) {
  execFileSync("rm", ["-f", root + "public/liquidate-autofill.zip"]);
  execFileSync("zip", ["-qr", root + "public/liquidate-autofill.zip", "."], {cwd: root + "extension"});
}
console.log("extension built, rules v" + rules.version);
