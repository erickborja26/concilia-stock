import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { applyPatch } from "diff";

test("CLI de proyecto con salida JSON, parche aplicable y originales intactos", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "codigo-claro-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(join(dir, "node_modules"));
  await writeFile(join(dir, "node_modules", "ignorar.js"), "(");
  const original = "def libre(x):\n    return True if x is None else False\n";
  const fichero = join(dir, "reservas.py");
  await writeFile(fichero, original);
  const cli = (...args) =>
    spawnSync(process.execPath, ["scripts/analizar.mjs", ...args], {
      encoding: "utf8",
    });
  const info = cli(dir, "--json");
  assert.equal(info.status, 1);
  const datos = JSON.parse(info.stdout);
  assert.equal(datos.archivos.length, 1);
  assert.equal(datos.archivos[0].ruta, "reservas.py");
  const parche = cli(dir, "--patch");
  assert.equal(parche.status, 1);
  const propuesta = applyPatch(original, parche.stdout);
  assert.equal(propuesta, "def libre(x):\n    return (x is None)\n");
  assert.equal(await readFile(fichero, "utf8"), original);
  await writeFile(fichero, propuesta);
  assert.equal(cli(dir).status, 0);
  await writeFile(join(dir, "grande.js"), "a".repeat(200000));
  assert.equal(cli(dir).status, 2);
});
