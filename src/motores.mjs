import iniciarBiome, { Workspace as Biome } from "@biomejs/wasm-web";
import iniciarRuff, {
  Workspace as Ruff,
  PositionEncoding,
} from "@astral-sh/ruff-wasm-web";
import { format } from "prettier/standalone";
import javaPlugin from "prettier-plugin-java";

const cargas = new Map();
async function binario(nombre, paquete) {
  if (import.meta.url.startsWith("file:")) {
    const { readFile } = await import("node:fs/promises");
    return readFile(
      new URL(
        "../node_modules/" + paquete + "/" + nombre + "_wasm_bg.wasm",
        import.meta.url,
      ),
    );
  }
  const respuesta = await fetch(
    new URL("./" + nombre + ".wasm.gz", import.meta.url),
  );
  if (!respuesta.ok)
    throw new Error("Error HTTP " + respuesta.status + " al cargar " + nombre);
  return new Response(
    respuesta.body.pipeThrough(new DecompressionStream("gzip")),
  ).arrayBuffer();
}
async function iniciar(nombre, paquete, init) {
  if (!cargas.has(nombre)) {
    cargas.set(
      nombre,
      binario(nombre, paquete)
        .then((bytes) => init({ module_or_path: bytes }))
        .catch((error) => {
          cargas.delete(nombre);
          throw new Error(
            "No se pudo cargar " +
              nombre +
              ". Vuelve a analizar. " +
              error.message,
          );
        }),
    );
  }
  await cargas.get(nombre);
}
function lineas(codigo) {
  const inicio = [0];
  for (const m of codigo.matchAll(/\r\n?|\n/g))
    inicio.push(m.index + m[0].length);
  return inicio;
}
function indicesUtf8(codigo) {
  const mapa = new Uint32Array(new TextEncoder().encode(codigo).length + 1);
  let byte = 0,
    unidad = 0;
  for (const letra of codigo) {
    const cp = letra.codePointAt(0);
    mapa[byte] = unidad;
    byte += cp < 128 ? 1 : cp < 2048 ? 2 : cp < 65536 ? 3 : 4;
    unidad += letra.length;
  }
  mapa[byte] = unidad;
  return mapa;
}
function lineaDe(inicios, posicion) {
  let a = 0,
    b = inicios.length;
  while (a + 1 < b) {
    const m = (a + b) >>> 1;
    if (inicios[m] <= posicion) a = m;
    else b = m;
  }
  return a + 1;
}
export async function biome(ruta, fuente, corregir) {
  await iniciar("biome", "@biomejs/wasm-web", iniciarBiome);
  const ws = new Biome();
  try {
    const { projectKey } = ws.openProject({
      path: "/proyecto",
      openUninitialized: true,
    });
    ws.updateSettings({
      projectKey,
      configuration: {
        formatter: {
          indentStyle: "space",
          lineEnding: fuente.includes("\r\n") ? "crlf" : "lf",
        },
        linter: { enabled: true, rules: { recommended: true } },
      },
    });
    // Nombre sintético: el perfil de análisis depende de la extensión, nunca de una configuración cargada.
    const loc = {
      projectKey,
      path: "/proyecto/fuente." + ruta.split(".").pop().toLowerCase(),
    };
    ws.openFile({
      ...loc,
      content: { type: "fromClient", version: 0, content: fuente },
    });
    const resultado = ws.pullDiagnostics({
      ...loc,
      categories: ["syntax", "lint"],
    });
    const mapa = indicesUtf8(fuente),
      filas = lineas(fuente);
    const hallazgos = resultado.diagnostics.map((d) => {
      const [a, b] = d.location.span ?? [0, 0];
      const desde = mapa[a] ?? 0,
        hasta = mapa[b] ?? desde;
      const linea = lineaDe(filas, desde);
      const categoria = d.category ?? "parse";
      const guia = d.advices.advices
        .find((a) => a.log)
        ?.log[1].map((x) => x.content)
        .join("");
      return {
        motor: "Biome",
        regla: categoria,
        tipo: categoria.includes("/security/")
          ? "Seguridad"
          : categoria === "parse" || categoria.includes("/correctness/")
            ? "Error"
            : "Calidad",
        mensaje: d.description,
        accion: guia ?? "Revisar el fragmento señalado.",
        desde,
        hasta,
        linea,
        columna: desde - filas[linea - 1] + 1,
        severidad: d.severity,
      };
    });
    const invalido =
      resultado.parseErrors > 0 || hallazgos.some((h) => h.regla === "parse");
    const codigo =
      corregir && !invalido && fuente.trim()
        ? ws.fixFile({
            ...loc,
            ruleCategories: ["lint"],
            fixFileMode: "safeFixes",
            shouldFormat: true,
          }).code
        : fuente;
    return { hallazgos, codigo, invalido };
  } finally {
    ws.free();
  }
}

export async function ruff(ruta, fuente, corregir) {
  await iniciar("ruff", "@astral-sh/ruff-wasm-web", iniciarRuff);
  const ws = new Ruff(
    {
      lint: { select: ["E4", "E7", "E9", "F", "B", "S", "SIM"] },
      format: { "line-ending": fuente.includes("\r\n") ? "cr-lf" : "lf" },
    },
    PositionEncoding.Utf16,
  );
  try {
    const diagnosticos = ws.check(fuente),
      filas = lineas(fuente);
    const posicion = (p) => (filas[p.row - 1] ?? fuente.length) + p.column - 1;
    const hallazgos = diagnosticos.map((d) => ({
      motor: "Ruff",
      regla: d.code ?? "invalid-syntax",
      tipo: /^S\d/.test(d.code)
        ? "Seguridad"
        : /^(F8|E9|invalid)/.test(d.code)
          ? "Error"
          : "Calidad",
      mensaje: d.message,
      accion:
        d.fix?.message ??
        d.subDiagnostics[0]?.message ??
        "Revisar la operación y comprobar el comportamiento esperado.",
      desde: posicion(d.start_location),
      hasta: posicion(d.end_location),
      linea: d.start_location.row,
      columna: d.start_location.column,
    }));
    let codigo = fuente;
    const invalido = hallazgos.some((h) => h.regla === "invalid-syntax");
    if (corregir && !invalido && fuente.trim()) {
      // La API web entrega ediciones incluso cuando requieren decisión humana.
      // Solo admitimos reglas de limpieza léxica con ediciones independientes.
      const ediciones = diagnosticos
        .filter((d) => ["E703", "F541"].includes(d.code))
        .flatMap((d) => d.fix?.edits ?? [])
        .map((e) => ({
          a: posicion(e.location),
          b: posicion(e.end_location),
          texto: e.content ?? "",
        }))
        .sort((x, y) => y.a - x.a || y.b - x.b);
      let limite = fuente.length;
      for (const e of ediciones) {
        if (e.b > limite) continue;
        codigo = codigo.slice(0, e.a) + e.texto + codigo.slice(e.b);
        limite = e.a;
      }
      codigo = ws.format(codigo);
    }
    return { hallazgos, codigo, invalido };
  } finally {
    ws.free();
  }
}

export async function java(ruta, fuente, corregir) {
  if (!fuente.trim()) return { hallazgos: [], codigo: fuente, invalido: false };
  try {
    const codigo = await format(fuente, {
      parser: "java",
      plugins: [javaPlugin],
      endOfLine: "auto",
    });
    return {
      hallazgos: [],
      codigo: corregir ? codigo : fuente,
      invalido: false,
    };
  } catch (e) {
    const ubicacion = /line:\s*(\d+),\s*column:\s*(\d+)/i.exec(e.message);
    const linea = Number(ubicacion?.[1] ?? 1),
      columna = Number(ubicacion?.[2] ?? 1);
    const desde = (lineas(fuente)[linea - 1] ?? 0) + columna - 1;
    return {
      codigo: fuente,
      invalido: true,
      hallazgos: [
        {
          motor: "Prettier Java",
          regla: "java/parse",
          tipo: "Error",
          mensaje: "El parser de Java no pudo interpretar la fuente.",
          accion: e.message.split("\n").slice(0, 3).join(" ").slice(0, 330),
          desde,
          hasta: desde,
          linea,
          columna,
        },
      ],
    };
  }
}
