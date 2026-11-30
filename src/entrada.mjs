import { python } from "./gramaticas.mjs";

// Solo reparar cabeceras reconocidas por la gramática y por un diagnóstico de Ruff.
export function repararCabecera(codigo, diagnosticos) {
  const errores = diagnosticos.filter((d) => d.regla === "invalid-syntax");
  if (errores.length !== 1) return;
  const d = errores[0];
  const faltaColon = d.mensaje.startsWith("Expected `:`");
  if (
    !faltaColon &&
    !d.mensaje.includes("Expected an indented block after function definition")
  )
    return;
  const arbol = python.parse(codigo);
  let nodo = arbol.resolveInner(Math.max(0, d.desde - 1), -1);
  while (nodo && nodo.name !== "FunctionDefinition") nodo = nodo.parent;
  const params = nodo?.getChild("ParamList");
  if (!params || params.lastChild?.name !== ")") return;
  // Una anotación de retorno o un comentario complejo requiere revisión manual.
  const cola = codigo.slice(params.to);
  const primera = /^([ \t]*)(:?)([ \t]*)(#[^\r\n]*)?(\r?\n|$)/.exec(cola);
  if (!primera || !!primera[2] === faltaColon) return;
  const inicio = codigo.lastIndexOf("\n", nodo.from - 1) + 1;
  const sangria = /^[ \t]*/.exec(codigo.slice(inicio, nodo.from))[0];
  const resto = cola.slice(primera[0].length);
  const lineaCuerpo = resto
    .split(/\r?\n/)
    .find((l) => l.trim() && !l.trimStart().startsWith("#"));
  const tieneCuerpo =
    lineaCuerpo &&
    lineaCuerpo.startsWith(sangria) &&
    /^[ \t]/.test(lineaCuerpo.slice(sangria.length));
  const salto = primera[5] || (codigo.includes("\r\n") ? "\r\n" : "\n");
  const cabecera =
    codigo.slice(0, params.to) +
    ":" +
    primera[3] +
    (primera[4] ? (primera[2] ? "" : primera[1]) + primera[4] : "");
  const plantilla = tieneCuerpo
    ? ""
    : sangria +
      (sangria.includes("\t") ? "\t" : "    ") +
      "raise NotImplementedError()" +
      salto;
  return {
    codigo: cabecera + salto + plantilla + resto,
    mensaje: tieneCuerpo
      ? "Faltan los dos puntos al final de la cabecera."
      : faltaColon
        ? "A la definición de la función le faltan los dos puntos y un cuerpo."
        : "La función necesita un cuerpo con sangría.",
    accion: tieneCuerpo
      ? "Añadir los dos puntos y conservar el cuerpo existente."
      : "Completar la cabecera y marcar el cuerpo como pendiente. Define qué debe devolver la función.",
  };
}
