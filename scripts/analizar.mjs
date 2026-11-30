import { readdir, readFile, stat, lstat } from "node:fs/promises";
import { basename, join, relative, resolve, sep } from "node:path";
import { analizar } from "../src/analizador.mjs";
import { lenguajeDe, omitir, maxBytes, maxArchivos } from "../src/archivos.mjs";

const ayuda = "Uso: npm run analizar -- <archivo o carpeta> [--json | --patch]";
async function main(args) {
  if (args.length === 1 && args[0] === "--help") {
    console.log(ayuda);
    return 0;
  }
  const [ruta, modo] = args;
  if (
    !ruta ||
    args.length > 2 ||
    (modo && !["--json", "--patch"].includes(modo))
  )
    throw new Error(ayuda);
  const inicio = resolve(ruta),
    carpeta = (await stat(inicio)).isDirectory();
  const archivos = [],
    omitidos = [];
  async function recorrer(actual) {
    const nombre = carpeta
      ? relative(inicio, actual).split(sep).join("/")
      : basename(actual);
    if (nombre && carpeta && omitir(nombre)) return;
    const info = await lstat(actual);
    if (info.isDirectory()) {
      for (const entrada of (await readdir(actual)).sort())
        await recorrer(join(actual, entrada));
      return;
    }
    if (!info.isFile() || !lenguajeDe(nombre)) return;
    if (
      /[\u0000-\u001f\u007f]/u.test(nombre) ||
      info.size > maxBytes ||
      archivos.length >= maxArchivos
    ) {
      omitidos.push(nombre);
      return;
    }
    try {
      const original = new TextDecoder("utf-8", {
        fatal: true,
        ignoreBOM: true,
      }).decode(await readFile(actual));
      const {
        propuesta,
        original: fuente,
        parche,
        ...datos
      } = await analizar(nombre, original);
      archivos.push({
        ...datos,
        modificado: propuesta !== fuente,
        parche,
        procedencia: { declaracion: "indeterminada", evidencia: "" },
      });
    } catch (e) {
      archivos.push({ ruta: nombre, error: e.message });
    }
  }
  await recorrer(inicio);
  if (!archivos.length && !omitidos.length)
    throw new Error("No se encontraron archivos compatibles.");
  if (modo === "--json") {
    console.log(
      JSON.stringify(
        {
          version: 1,
          omitidos,
          archivos: archivos.map(({ parche, ...datos }) => datos),
        },
        null,
        2,
      ),
    );
  } else {
    for (const f of archivos) {
      if (f.error) {
        console.error(f.ruta + ": " + f.error);
        continue;
      }
      if (modo === "--patch") {
        process.stdout.write(f.parche);
        if (f.nota) console.error(f.ruta + ": " + f.nota);
        continue;
      }
      console.log(
        f.ruta +
          ": " +
          f.hallazgos.length +
          " hallazgos, " +
          f.pendientes.length +
          " pendientes tras la propuesta.",
      );
      for (const h of f.hallazgos)
        console.log(
          "  " +
            h.linea +
            ":" +
            h.columna +
            " " +
            h.regla +
            " " +
            h.mensaje +
            " " +
            h.accion,
        );
      if (f.nota) console.log("  " + f.nota);
    }
    if (omitidos.length)
      console.error(
        "Omitidos por tamaño, nombre o límite de archivos: " +
          omitidos.join(", "),
      );
  }
  if (omitidos.length || archivos.some((f) => f.error || f.nota)) return 2;
  return archivos.some((f) => f.hallazgos.length) ? 1 : 0;
}
try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
