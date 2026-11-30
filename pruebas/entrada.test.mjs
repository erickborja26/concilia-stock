import test from "node:test";
import assert from "node:assert/strict";
import { analizar } from "../src/analizador.mjs";

test("una frase inválida tiene diagnóstico localizado y conserva el original", async () => {
  for (const ruta of ["texto.py", "texto.js", "texto.java", "texto.json"]) {
    const original = "esto no es código";
    const r = await analizar(ruta, original);
    assert.equal(r.estado, "sintaxis inválida", ruta);
    assert.equal(r.propuesta, original);
    assert(r.hallazgos.some((h) => h.tipo === "Error" && h.linea === 1));
  }
});
test("el nombre aislado pide contexto y los datos JSON válidos conservan su significado", async () => {
  for (const ruta of ["m.py", "m.js", "m.ts"]) {
    const r = await analizar(ruta, "hola");
    assert(r.hallazgos.some((h) => h.regla === "ENTRADA-01"));
    assert.notEqual(r.estado, "sintaxis inválida");
  }
  for (const valor of ['"hola"', "13", "false", "null"]) {
    const r = await analizar("datos.json", valor);
    assert.equal(r.estado, "analizado");
    assert.deepEqual(JSON.parse(r.propuesta), JSON.parse(valor));
    assert.equal(r.hallazgos.length, 0);
  }
  assert.equal((await analizar("m.py", " \n")).estado, "vacío");
});
test("la cabecera incompleta conserva función y parámetros y declara la tarea pendiente", async () => {
  for (const fuente of [
    "def sumar(x,y)",
    "def precio(cantidad,tasa):",
    "def procesar(a,\n b)",
  ]) {
    const r = await analizar("agenda.py", fuente);
    assert.equal(r.estado, "sintaxis reparada");
    assert.match(r.propuesta, /raise NotImplementedError\(\)/);
    assert(r.pendientes.some((h) => h.regla === "PY-IMPLEMENTAR"));
    assert.equal((await analizar("agenda.py", r.propuesta)).parche, "");
  }
});
test("la reparación conserva un cuerpo existente y descarta cambios ambiguos", async () => {
  const r = await analizar(
    "otra.py",
    "def medir(a,b) # escala\r\n    return a * b\r\n",
  );
  assert.match(r.propuesta, /# escala/);
  assert.match(r.propuesta, /return a \* b/);
  assert(!r.propuesta.includes("NotImplementedError"));
  for (const invalida of ["def x(3)", "def x(a)\n    return (", "def (a):"]) {
    assert.equal((await analizar("m.py", invalida)).propuesta, invalida);
  }
});
test("calcula sumas literales exactas en asignaciones y respeta los operandos desconocidos", async () => {
  for (const [s, valor] of [
    ["6 + 7", "13"],
    ["18+24", "42"],
    ["9007199254740993+2", "9007199254740995"],
  ]) {
    const r = await analizar("m.py", "total = " + s);
    assert.equal(r.propuesta, "total = " + valor + "\n");
    assert(r.hallazgos.some((h) => h.regla === "PY-SUMA"));
    assert.equal(r.pendientes.length, 0);
  }
  for (const s of ["a+b", '"6" + "7"', "f(6)+7", "6.0+7", "6-7"]) {
    const r = await analizar("m.py", "total = " + s);
    assert(!r.hallazgos.some((h) => h.regla === "PY-SUMA"));
  }
});
