import { createTwoFilesPatch } from "./gramaticas.mjs";
import { lenguajeDe, maxBytes } from "./archivos.mjs";
import { repararCabecera } from "./entrada.mjs";
import { estructura } from "./estructura.mjs";
import { biome, ruff, java } from "./motores.mjs";

// Una regla especializada puede describir el mismo nodo que la revisión estructural.
const equivalencias = {
  "CAL-01": ["noUselessTernary", "SIM210"],
  "CAL-02": ["noUnusedVariables", "F841"],
  "CAL-03": ["noDoubleEquals"],
  "ERR-02": ["noDuplicateObjectKeys"],
  "ERR-03": ["B006"],
  "SEG-01": ["noGlobalEval", "S102", "S307"],
  "CAL-04": ["noEmptyBlockStatements", "E722"],
  "SIN-01": ["parse", "invalid-syntax", "java/parse"],
};
function combinar(externos, locales) {
  // Biome señala la primera clave JSON y Lezer cada repetición posterior.
  const repetidas = locales.some((h) => h.regla === "ERR-02");
  const resultado = externos.filter(
    (h) => !(repetidas && h.regla.endsWith("/noDuplicateObjectKeys")),
  );
  for (const h of locales) {
    const coincide = resultado.find(
      (e) =>
        e.linea === h.linea &&
        (equivalencias[h.regla] ?? []).some(
          (r) => e.regla === r || e.regla.endsWith("/" + r),
        ) &&
        h.desde <= e.hasta &&
        e.desde <= h.hasta,
    );
    if (!coincide) resultado.push({ ...h, motor: "Código Claro" });
  }
  return resultado.sort(
    (a, b) => a.desde - b.desde || a.regla.localeCompare(b.regla),
  );
}
function tokensJson(texto) {
  return texto.match(/"(?:\\[\s\S]|[^"\\])*"|[^\s"]/gu) ?? [];
}
export async function analizar(ruta, original) {
  const idioma = lenguajeDe(ruta);
  if (!idioma) throw new Error("Extensión no compatible: " + ruta);
  if (new TextEncoder().encode(original).length > maxBytes)
    throw new Error("El archivo supera los 192 KiB: " + ruta);
  if (original.includes("\0"))
    throw new Error("Se esperaba un archivo de texto UTF-8: " + ruta);
  const revisar = idioma === "python" ? ruff : idioma === "java" ? java : biome;
  const motor =
    idioma === "python"
      ? "Ruff"
      : idioma === "java"
        ? "Lezer + Prettier Java"
        : "Biome";
  const inicial = await revisar(ruta, original, false);
  const local = estructura(ruta, original);
  const reparacion =
    idioma === "python" && inicial.invalido
      ? repararCabecera(original, inicial.hallazgos)
      : undefined;
  const hallazgos = combinar(inicial.hallazgos, local.hallazgos);
  let propuesta = original,
    pendientes = hallazgos,
    formato = false,
    nota = "";
  if (reparacion) {
    const diagnostico = hallazgos.find((h) => h.regla === "invalid-syntax");
    if (diagnostico)
      Object.assign(diagnostico, {
        mensaje: reparacion.mensaje,
        accion: reparacion.accion,
      });
  }
  if (
    reparacion ||
    (!inicial.invalido && !local.hallazgos.some((h) => h.regla === "SIN-01"))
  ) {
    const cambio = await revisar(
      ruta,
      reparacion?.codigo ?? local.codigo,
      true,
    );
    if (!cambio.invalido) {
      propuesta = cambio.codigo;
      if (
        idioma === "json" &&
        JSON.stringify(tokensJson(original)) !==
          JSON.stringify(tokensJson(propuesta))
      )
        propuesta = original;
      formato = propuesta !== local.codigo;
    }
    if (propuesta !== original) {
      const fin = await revisar(ruta, propuesta, false),
        finalLocal = estructura(ruta, propuesta);
      if (
        fin.invalido ||
        finalLocal.hallazgos.some((h) => h.regla === "SIN-01")
      ) {
        propuesta = original;
        formato = false;
        nota =
          "La segunda revisión detectó un error de sintaxis y se conservó el original.";
      } else pendientes = combinar(fin.hallazgos, finalLocal.hallazgos);
    }
  }
  const sintaxis = hallazgos.find((h) =>
    ["SIN-01", "parse", "java/parse", "invalid-syntax"].includes(h.regla),
  );
  const estado = !original.trim()
    ? "vacío"
    : sintaxis && propuesta === original
      ? "sintaxis inválida"
      : reparacion && propuesta !== original
        ? "sintaxis reparada"
        : "analizado";
  return {
    ruta,
    idioma,
    motor,
    estado,
    hallazgos,
    pendientes,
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
