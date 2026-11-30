import test from "node:test";
import assert from "node:assert/strict";
import { applyPatch } from "diff";
import { analizar } from "../src/analizador.mjs";
import { ejemplos } from "../docs/ejemplos.mjs";
import { lenguajeDe, omitir } from "../src/archivos.mjs";

for (const [i, [iniciales, pendientes]] of [
  [3, 1],
  [2, 1],
  [2, 0],
  [1, 1],
].entries()) {
  test("Ejemplo reproducible: " + ejemplos[i].ruta, async () => {
    const { ruta, codigo } = ejemplos[i],
      r = await analizar(ruta, codigo);
    assert.equal(r.hallazgos.length, iniciales);
    assert.equal(r.pendientes.length, pendientes);
    assert.equal(applyPatch(codigo, r.parche), r.propuesta);
    assert.equal((await analizar(ruta, r.propuesta)).parche, "");
    assert.equal(r.nota, "");
  });
}

test("conserva los resultados conocidos de aprobación en los límites", async () => {
  // Solo se importa el ejemplo fijo mantenido en este repositorio.
  const ejemplo = ejemplos[0],
    r = await analizar(ejemplo.ruta, ejemplo.codigo);
  for (const codigo of [ejemplo.codigo, r.propuesta]) {
    const modulo = await import(
      "data:text/javascript," + encodeURIComponent(codigo)
    );
    assert.deepEqual([10, 11, 12].map(modulo.aprueba), [false, true, true]);
    assert.equal(modulo.coincide("11", 11), true);
  }
});

test("reglas de sintaxis bloquean la propuesta aunque haya otros hallazgos", async () => {
  for (const [ruta, codigo] of [
    ["m.js", "function ("],
    ["m.java", "class A {"],
    ["m.py", "def f(:\n"],
    ["m.json", '{"a":1,}'],
  ]) {
    const r = await analizar(ruta, codigo);
    assert(
      r.hallazgos.some((h) =>
        ["SIN-01", "parse", "invalid-syntax", "java/parse"].includes(h.regla),
      ),
      ruta,
    );
    assert.equal(r.propuesta, codigo);
  }
});
test("alcance local: una captura, un componente JSX y la evaluación dinámica conservan sus variables", async () => {
  for (const [ruta, codigo] of [
    ["m.js", "function f(){\n const a=1;\n return () => a;\n}"],
    ["m.jsx", 'function f(){\n const Icon="span";\n return <Icon/>;\n}'],
    ["m.js", 'function f(){\n const a=1;\n return eval("a");\n}'],
    [
      "m.js",
      String.raw`function f(){
 const dato=1;
 return d\u0061to;
}`,
    ],
  ]) {
    const r = await analizar(ruta, codigo);
    assert(r.propuesta.includes("const "), ruta);
  }
});
test("un inicializador con efectos y el comentario de una declaración se conservan", async () => {
  for (const declaracion of [
    "const tmp = registrar();",
    "const tmp = 1; // motivo",
    "const tmp = /* conservar */ 1;",
  ]) {
    const r = await analizar(
      "m.js",
      "function f(){\n  " + declaracion + "\n  return 2;\n}\n",
    );
    assert(r.propuesta.includes("const tmp"));
    assert(
      r.hallazgos.some(
        (h) => h.regla.endsWith("noUnusedVariables") && !h.automatica,
      ),
    );
  }
});
test("las comparaciones encadenadas y la igualdad sobrecargable en Python no se simplifican", async () => {
  for (const expr of ["a < b is None", "a == b"]) {
    const codigo = "def f(a,b):\n    return True if " + expr + " else False\n";
    assert.equal(
      (await analizar("m.py", codigo)).propuesta,
      codigo.replace("a,b", "a, b"),
    );
  }
});
test("una clave repetida se reconoce a pesar de los escapes y conserva ambos valores", async () => {
  const codigo = String.raw`{"x":1,"\u0078":9007199254740993,"b":{"x":2}}`;
  const r = await analizar("m.json", codigo);
  assert.equal(r.hallazgos.filter((h) => h.regla === "ERR-02").length, 1);
  assert(r.propuesta.includes("9007199254740993"));
  assert(r.propuesta.includes("\\u0078"));
});
test("sintaxis de TypeScript y TSX", async () => {
  for (const [ruta, codigo] of [
    ["x.ts", "export const ok=(x:number)=>x>2?true:false"],
    ["x.tsx", "export const V=(x:{n:number})=><b>{x.n>0?true:false}</b>"],
  ]) {
    const r = await analizar(ruta, codigo);
    assert.equal(r.hallazgos[0].regla, "lint/complexity/noUselessTernary");
    assert.equal(r.pendientes.length, 0);
    assert.equal(r.nota, "");
  }
});
test("riesgos están localizados en nodos de código, sin interpretar texto ni comentarios", async () => {
  const codigo =
    '// eval(foo)\r\nconst t = "dato.innerHTML = valor";\r\neval(entrada);\r\ncontenedor.innerHTML = texto;\r\n';
  const r = await analizar("x.js", codigo);
  assert.deepEqual(
    r.hallazgos
      .filter((h) => h.tipo === "Seguridad")
      .map((h) => [h.regla, h.linea, h.columna]),
    [
      ["lint/security/noGlobalEval", 3, 1],
      ["SEG-02", 4, 1],
    ],
  );
  assert.equal(r.pendientes.filter((h) => h.tipo === "Seguridad").length, 2);
  assert.equal(
    (await analizar("x.py", "exec(texto)")).hallazgos.find(
      (h) => h.tipo === "Seguridad",
    ).regla,
    "S102",
  );
  assert.equal(
    (
      await analizar(
        "X.java",
        "class X { void x(String dato) throws Exception { Runtime.getRuntime().exec(dato); } }",
      )
    ).hallazgos[0].regla,
    "SEG-03",
  );
});
test("divide por cero, variable devuelta sin inicializar y captura vacía", async () => {
  const casos = [
    ["x.py", "resultado=2//0", "ERR-01"],
    ["x.java", "class X { int x(){ int n; return n; } }", "ERR-04"],
    ["x.js", "function x(){let n; return n;}", "ERR-04"],
    ["x.js", "try {f()} catch(e) {}", "CAL-04"],
  ];
  for (const [ruta, codigo, regla] of casos)
    assert(
      (await analizar(ruta, codigo)).hallazgos.some((h) => h.regla === regla),
      ruta,
    );
});
test("entradas vacías, límites, extensiones y exclusiones", async () => {
  assert.deepEqual((await analizar("m.py", "")).hallazgos, []);
  assert(
    (await analizar("m.json", "")).hallazgos.some((h) =>
      ["SIN-01", "parse", "invalid-syntax", "java/parse"].includes(h.regla),
    ),
  );
  await assert.rejects(analizar("m.rs", ""), /Extensión/);
  await assert.rejects(analizar("m.js", "\0"), /texto/);
  await assert.rejects(analizar("m.js", "ñ".repeat(100000)), /192/);
  assert(!lenguajeDe("js"));
  assert.equal(lenguajeDe("lib/X.TSX"), "tsx");
  assert(omitir("p/node_modules/a.js"));
  assert(!omitir("p/src/a.js"));
});

test("Ruff corrige F541 y E703, conserva F821 y ubica el nombre en el original", async () => {
  const { ruta, codigo } = ejemplos.find((e) => e.ruta === "informe.py");
  const r = await analizar(ruta, codigo);
  assert.deepEqual(
    r.hallazgos.map((h) => h.regla),
    ["F541", "E703", "F821"],
  );
  assert.deepEqual(
    r.pendientes.map((h) => h.regla),
    ["F821"],
  );
  assert.equal(
    r.propuesta,
    'def saludo():\n    print("listo")\n    return sin_definir\n',
  );
  const h = r.hallazgos[2];
  assert.equal(codigo.slice(h.desde, h.hasta), "sin_definir");
});
test("Biome reconoce NaN y conserva las posiciones UTF-16 después de un emoji", async () => {
  const codigo =
    'const mensaje="🌡️"; export const medir=(n:number)=>n===NaN?mensaje:"";';
  const r = await analizar("sensor.ts", codigo);
  const h = r.hallazgos.find((h) => h.regla.endsWith("/useIsNan"));
  assert(h);
  assert.equal(h.motor, "Biome");
  assert(codigo.slice(h.desde, h.hasta).includes("NaN"));
  assert.equal(h.columna, h.desde + 1);
});
test("el caso de inventario conserva el sentido del faltante y elimina el local literal", async () => {
  const { ruta, codigo } = ejemplos.find((e) => e.ruta === "Inventario.java");
  const r = await analizar(ruta, codigo);
  assert.equal(r.hallazgos.length, 2);
  assert.equal(r.pendientes.length, 0);
  assert(!r.propuesta.includes("temporal"));
  assert(r.propuesta.includes("contado < registrado"));
  assert.equal(applyPatch(codigo, r.parche), r.propuesta);
});
