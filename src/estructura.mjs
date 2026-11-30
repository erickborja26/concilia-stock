import { java, javascript, json, python } from "./gramaticas.mjs";
import { inspeccionar } from "./reglas.mjs";
import { lenguajeDe } from "./archivos.mjs";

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
function buscar(codigo, idioma) {
  if (idioma !== "json" && !codigo.trim()) return [];
  const arbol = gramaticas.get(idioma).parse(codigo);
  const hallazgos = inspeccionar(arbol, codigo, idioma);
  // Un identificador aislado es sintaxis válida en varios lenguajes. Indicar
  // la falta de contexto sin diagnosticarlo como una infracción sintáctica.
  const raiz = arbol.topNode,
    expr = raiz.firstChild;
  if (
    expr?.name === "ExpressionStatement" &&
    !expr.nextSibling &&
    expr.firstChild?.name === "VariableName" &&
    /^[\p{L}_$][\p{L}\p{M}\p{N}_$]*;?$/u.test(codigo.trim())
  ) {
    hallazgos.push({
      regla: "ENTRADA-01",
      tipo: "Revisión",
      mensaje: "Solo se recibió un nombre aislado.",
      accion:
        "Si querías analizar un programa, pega también la asignación, llamada o definición que utiliza este nombre.",
      desde: expr.from,
      hasta: expr.to,
    });
  }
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

export function estructura(ruta, codigo) {
  const idioma = lenguajeDe(ruta);
  const reglas = buscar(codigo, idioma);
  return {
    hallazgos: ubicar(codigo, reglas),
    codigo: reglas.some((h) => h.regla === "SIN-01")
      ? codigo
      : aplicar(codigo, reglas),
  };
}
