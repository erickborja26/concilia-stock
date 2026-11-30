// Ejecutar desde la raíz del ZIP tras npm ci --ignore-scripts.
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { applyPatch } from "diff";
import { analizar } from "../src/analizador.mjs";
import { ejemplos } from "../docs/ejemplos.mjs";

const componentes = [
  "docs/app.mjs",
  "docs/worker.mjs",
  "scripts/analizar.mjs",
  "scripts/compilar.mjs",
];
const entradas = ejemplos.map((e) => ({ ...e, grupo: "ejemplos" }));
for (const ruta of componentes) {
  entradas.push({
    grupo: "implementación",
    ruta,
    codigo: await readFile(ruta, "utf8"),
  });
}
const filas = [];
for (const { grupo, ruta, codigo } of entradas) {
  const primero = await analizar(ruta, codigo);
  const segundo = await analizar(ruta, primero.propuesta);
  const reconstruido = primero.parche
    ? applyPatch(codigo, primero.parche)
    : codigo;
  filas.push({
    grupo,
    ruta,
    sha256: createHash("sha256").update(codigo).digest("hex"),
    iniciales: primero.hallazgos.map((h) => h.regla),
    pendientes: primero.pendientes.map((h) => h.regla),
    estado: primero.estado,
    modificado: codigo !== primero.propuesta,
    parche_reproduce_propuesta: reconstruido === primero.propuesta,
    estable_en_segunda_pasada: segundo.propuesta === primero.propuesta,
  });
}
console.log(JSON.stringify(filas, null, 2));
