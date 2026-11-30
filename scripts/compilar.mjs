import { build } from "esbuild";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

await mkdir("docs/motor", { recursive: true });
const result = await build({
  entryPoints: ["src/analizador.mjs", "src/archivos.mjs"],
  outdir: "docs/motor",
  outExtension: { ".js": ".mjs" },
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  minify: true,
  legalComments: "eof",
  metafile: true,
});
const packages = new Set();
for (const input of Object.keys(result.metafile.inputs)) {
  const match = input.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)/);
  if (match) packages.add(match[1]);
}
const notices = [];
for (const name of [...packages].sort()) {
  const directory = join("node_modules", name);
  const pkg = JSON.parse(
    await readFile(join(directory, "package.json"), "utf8"),
  );
  const license = await readFile(join(directory, "LICENSE"), "utf8");
  notices.push(name + " " + pkg.version + "\n\n" + license.trim());
  if (name === "prettier")
    notices.push(
      await readFile(join(directory, "THIRD-PARTY-NOTICES.md"), "utf8"),
    );
}
await writeFile(
  "docs/motor/LICENCIAS.txt",
  notices.join("\n\n----------------------------------------\n\n") + "\n",
);
