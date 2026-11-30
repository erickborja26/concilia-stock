import {
  java,
  javascript,
  json,
  python,
  createTwoFilesPatch,
} from "./gramaticas.mjs";
import { inspeccionar } from "./reglas.mjs";
import { lenguajeDe, maxBytes } from "./archivos.mjs";
import { format } from "prettier/standalone";
import babel from "prettier/plugins/babel";
import estree from "prettier/plugins/estree";

const gramaticas = new Map(
  Object.entries({
    java,
    javascript,
    json,
    python,
    jsx: javascript.configure({ dialect: "jsx" }),
    typescript: javascript.configure({ dialect: "ts" }),
    tsx: javascript.configure({ dialect: "ts jsx" }),
  }),
);
const formatos = {
  javascript: "babel",
  jsx: "babel",
  typescript: "babel-ts",
  tsx: "babel-ts",
  json: "json",
};

function buscar(codigo, idioma) {
  if (idioma !== "json" && !codigo.trim()) return [];
  const arbol = gramaticas.get(idioma).parse(codigo);
  const hallazgos = inspeccionar(arbol, codigo, idioma);
  if (idioma === "json" && !hallazgos.some((h) => h.regla === "SIN-01")) {
    try {
      JSON.parse(codigo);
    } catch {
      hallazgos.push({
        regla: "SIN-01",
        tipo: "Error",
        mensaje: "El documento incumple la sintaxis JSON estricta.",
        accion:
          "Revisar las cadenas, los números y la estructura del documento.",
        desde: 0,
        hasta: 0,
      });
    }
  }
  return hallazgos.sort(
    (a, b) => a.desde - b.desde || a.regla.localeCompare(b.regla),
  );
}

function aplicar(codigo, hallazgos) {
  let limite = codigo.length;
  let resultado = codigo;
  for (const h of hallazgos.filter((h) => h.cambio !== undefined).reverse()) {
    const { desde, hasta } = h.edicion ?? h;
    if (hasta > limite) continue;
    resultado = resultado.slice(0, desde) + h.cambio + resultado.slice(hasta);
    limite = desde;
  }
  return resultado;
}

async function formatear(codigo, idioma) {
  if (!formatos[idioma]) return codigo;
  const salida = await format(codigo, {
    parser: formatos[idioma],
    plugins: [babel, estree],
    embeddedLanguageFormatting: "off",
    endOfLine: "auto",
    filepath: idioma === "tsx" ? "entrada.tsx" : undefined,
  });
  // JSON puede contener enteros fuera del rango exacto de JavaScript o claves duplicadas.
  if (idioma === "json") {
    const tokens = (texto) =>
      texto.match(/"(?:\\[\s\S]|[^"\\])*"|[^\s"]/gu) || [];
    if (JSON.stringify(tokens(codigo)) !== JSON.stringify(tokens(salida)))
      return codigo;
  }
  return salida;
}

function ubicar(codigo, hallazgos) {
  const comienzos = [0];
  for (const m of codigo.matchAll(/\r\n?|\n/g))
    comienzos.push(m.index + m[0].length);
  return hallazgos.map(({ cambio, edicion, ...h }) => {
    let izq = 0,
      der = comienzos.length;
    while (izq + 1 < der) {
      const mitad = Math.floor((izq + der) / 2);
      if (comienzos[mitad] <= h.desde) izq = mitad;
      else der = mitad;
    }
    return {
      ...h,
      linea: izq + 1,
      columna: h.desde - comienzos[izq] + 1,
      automatica: cambio !== undefined,
    };
  });
}

export async function analizar(ruta, original) {
  const idioma = lenguajeDe(ruta);
  if (!gramaticas.has(idioma))
    throw new Error("Extensión no compatible: " + ruta);
  if (new TextEncoder().encode(original).length > maxBytes)
    throw new Error("El archivo supera los 192 KiB: " + ruta);
  if (original.includes("\0"))
    throw new Error("Se esperaba un archivo de texto UTF-8: " + ruta);
  const antes = buscar(original, idioma);
  let propuesta = original;
  let formato = false;
  let nota = "";
  if (!antes.some((h) => h.regla === "SIN-01") && original.trim()) {
    propuesta = aplicar(original, antes);
    try {
      const salida = await formatear(propuesta, idioma);
      formato = salida !== propuesta;
      propuesta = salida;
    } catch {
      nota =
        "El formateador no pudo interpretar este archivo. Revisa la sintaxis y la versión del lenguaje.";
      propuesta = original;
    }
  }
  let despues = propuesta === original ? antes : buscar(propuesta, idioma);
  if (propuesta !== original && despues.some((h) => h.regla === "SIN-01")) {
    propuesta = original;
    formato = false;
    despues = antes;
    nota =
      "Se descartó la propuesta al encontrar un problema de sintaxis durante la segunda revisión.";
  }
  return {
    ruta,
    idioma,
    hallazgos: ubicar(original, antes),
    pendientes: ubicar(propuesta, despues),
    original,
    propuesta,
    formato,
    nota,
    parche:
      propuesta === original
        ? ""
        : createTwoFilesPatch(
            "a/" + ruta,
            "b/" + ruta,
            original,
            propuesta,
            "",
            "",
            { context: 3 },
          ),
  };
}
