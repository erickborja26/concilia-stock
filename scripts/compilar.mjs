import { build } from "esbuild";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";

await mkdir("docs/motor", { recursive: true });
const result = await build({
  entryPoints: ["src/gramaticas.mjs"],
  outfile: "docs/motor/gramaticas.mjs",
  bundle: true, format: "esm", platform: "neutral", mainFields: ["module", "main"],
  target: "es2020", minify: true, legalComments: "none", metafile: true
});
const packages = new Set();
for (const input of Object.keys(result.metafile.inputs)) {
  const match = input.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)/);
  if (match) packages.add(match[1]);
}
const notices = [];
for (const name of [...packages].sort()) {
  const directory = join("node_modules", name);
  const pkg = JSON.parse(await readFile(join(directory, "package.json"), "utf8"));
  const license = await readFile(join(directory, "LICENSE"), "utf8");
  notices.push(name + " " + pkg.version + "\n\n" + license.trim());
}
await writeFile("docs/motor/LICENCIAS.txt", notices.join("\n\n----------------------------------------\n\n") + "\n");
