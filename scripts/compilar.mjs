import { build } from "esbuild";
import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { gzipSync } from "fflate";
import { join } from "node:path";

await mkdir("docs/motor", { recursive: true });
const result = await build({
  entryPoints: ["src/analizador.mjs", "src/archivos.mjs"],
  outdir: "docs/motor",
  outExtension: { ".js": ".mjs" },
  bundle: true,
  format: "esm",
  platform: "browser",
  external: ["node:fs/promises"],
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
  const archivos = await readdir(directory);
  const nombre = archivos.find((f) => /^licen[sc]e(?:\.txt|\.md)?$/i.test(f));
  const ruta =
    name === "@biomejs/wasm-web"
      ? "licencias/biome-MIT.txt"
      : join(directory, nombre ?? "LICENSE");
  const license = await readFile(ruta, "utf8");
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

for (const [motor, paquete] of [
  ["biome", "@biomejs/wasm-web"],
  ["ruff", "@astral-sh/ruff-wasm-web"],
]) {
  const wasm = await readFile(
    join("node_modules", paquete, motor + "_wasm_bg.wasm"),
  );
  await writeFile(
    join("docs/motor", motor + ".wasm.gz"),
    gzipSync(wasm, { level: 6, mtime: 0 }),
  );
}
