import {
  lenguajeDe,
  nombres,
  omitir,
  maxArchivos,
  maxBytes,
} from "./motor/archivos.mjs";
import { ejemplos } from "./ejemplos.mjs";

const el = (id) => document.getElementById(id);
const proyecto = new Map();
let ruta,
  trabajador,
  generacion = 0,
  ocupado = false,
  carga = 0;
let esperaEdicion;
let cancelarTrabajo,
  omisiones = [];
const texto = (tag, valor, clase) => {
  const n = document.createElement(tag);
  n.textContent = valor;
  if (clase) n.className = clase;
  return n;
};
function aviso(mensaje = "") {
  el("aviso").textContent = mensaje;
  el("aviso").hidden = !mensaje;
}
function archivo(codigo, ejemplo = false) {
  return {
    codigo,
    ejemplo,
    resultado: null,
    error: "",
    origen: ejemplo ? "asistida" : "indeterminada",
    evidencia: ejemplo
      ? "Ejemplo didáctico preparado con asistencia de IA para Código Claro."
      : "",
  };
}
function mostrarArchivo(nombre) {
  ruta = nombre;
  const item = proyecto.get(ruta);
  el("archivos").replaceChildren(
    ...Array.from(proyecto.keys(), (k) => new Option(k, k)),
  );
  el("archivos").value = ruta;
  el("quitar").disabled = proyecto.size === 1;
  el("codigo").value = item.codigo;
  el("codigo").scrollTop = el("lineas").scrollTop = 0;
  el("origen").value = item.origen;
  el("evidencia").value = item.evidencia;
  el("idioma").value = lenguajeDe(ruta);
  metricas();
  mostrarResultado();
}
function metricas() {
  const codigo = proyecto.get(ruta).codigo;
  if (codigo.length > maxBytes) {
    el("lineas").textContent = "";
    el("tamano").textContent = "Supera el límite de 192 KiB";
    return;
  }
  const cuenta = codigo.split(/\r\n?|\n/).length;
  el("lineas").textContent = Array.from(
    { length: Math.min(cuenta, 10000) },
    (_, i) => i + 1,
  ).join("\n");
  el("tamano").textContent =
    cuenta +
    (cuenta === 1 ? " línea" : " líneas") +
    " · " +
    new TextEncoder().encode(codigo).length +
    " B";
}
function saltar(h) {
  const editor = el("codigo");
  const fuente = proyecto.get(ruta).codigo;
  // textarea normaliza CRLF a LF. Las posiciones del informe pertenecen al archivo original.
  const desde = fuente.slice(0, h.desde).replace(/\r\n?/g, "\n").length;
  const hasta =
    desde + fuente.slice(h.desde, h.hasta).replace(/\r\n?/g, "\n").length;
  editor.focus();
  editor.setSelectionRange(desde, Math.max(desde, hasta));
  editor.scrollTop = Math.max(
    0,
    (h.linea - 3) * parseFloat(getComputedStyle(editor).lineHeight),
  );
}
function ficha(h, navegar = true) {
  const nodo = texto("article", "", "hallazgo");
  const meta = texto("div", "", "meta");
  const tipo = texto("span", h.tipo, "etiqueta");
  tipo.dataset.tipo = h.tipo;
  meta.append(tipo, texto("span", h.regla, "ubicacion"));
  const posicion = texto(
    navegar ? "button" : "span",
    "L" + h.linea + " · C" + h.columna,
    "ubicacion",
  );
  if (navegar) {
    posicion.title = "Ir a la línea " + h.linea + " del código original";
    posicion.onclick = () => saltar(h);
  }
  meta.append(posicion);
  nodo.append(meta, texto("h3", h.mensaje), texto("p", h.accion));
  return nodo;
}
function mostrarPropuesta() {
  const r = proyecto.get(ruta).resultado;
  if (!r) return;
  const salida = el("propuesta");
  if (el("vista").value === "codigo") salida.textContent = r.propuesta;
  else {
    const lineas = r.parche.trimEnd().split("\n");
    salida.replaceChildren(
      ...lineas.map((l) =>
        texto(
          "span",
          l + "\n",
          l.startsWith("+") ? "mas" : l.startsWith("-") ? "menos" : "",
        ),
      ),
    );
  }
}
function cantidad(n, singular, plural) {
  return n + " " + (n === 1 ? singular : plural);
}
function fichas(items, navegar = true) {
  const visibles = items.slice(0, 100).map((h) => ficha(h, navegar));
  if (items.length > 100)
    visibles.push(
      texto(
        "p",
        "Se muestran los primeros 100 hallazgos. El informe JSON contiene el detalle completo.",
      ),
    );
  return visibles;
}
function mostrarResultado() {
  const item = proyecto.get(ruta),
    r = item.resultado;
  const diagnostico = r?.hallazgos.find((h) =>
    ["SIN-01", "invalid-syntax", "parse", "java/parse"].includes(h.regla),
  );
  const explicacion =
    r?.estado === "vacío"
      ? "Entrada vacía. Pega código o carga un archivo para revisarlo."
      : r?.estado === "sintaxis inválida"
        ? "Error de sintaxis en " +
          nombres[r.idioma] +
          ", línea " +
          diagnostico.linea +
          ". Revisa el texto o selecciona el lenguaje que corresponde."
        : r?.estado === "sintaxis reparada"
          ? "Se encontró una definición incompleta. Abre Corrección para ver la propuesta y lo que falta implementar."
          : "";
  el("validacion").hidden = !explicacion;
  el("validacion").textContent = explicacion;
  el("herramienta").hidden = !r;
  el("herramienta").textContent = r
    ? "Herramientas: " + r.motor + " · Revisión estructural de Código Claro"
    : "";
  el("resumen").textContent = r
    ? r.estado === "vacío"
      ? "Entrada vacía"
      : cantidad(r.hallazgos.length, "hallazgo", "hallazgos")
    : "Sin analizar";
  const mensaje =
    item.error ||
    (ocupado
      ? "Analizando el proyecto…"
      : item.codigo.trim()
        ? "Preparando la revisión del texto…"
        : "Pega tu código. La revisión comienza al dejar de escribir.");
  el("hallazgos").replaceChildren(
    ...(r?.hallazgos.length
      ? fichas(r.hallazgos)
      : [
          texto(
            "p",
            r
              ? r.nota ||
                  (item.codigo.trim()
                    ? "Las reglas activas no encontraron hallazgos en este archivo."
                    : "El archivo está vacío.")
              : mensaje,
            "estado-vacio",
          ),
        ]),
  );
  const cambios = r && r.original !== r.propuesta;
  el("opciones-cambio").hidden =
    !r || r.estado === "vacío" || (!cambios && !!r.pendientes.length);
  el("descargar-codigo").textContent = cambios
    ? "Descargar código corregido"
    : "Descargar código revisado";
  if (r && !cambios) el("vista").value = "codigo";
  el("balance").textContent = !r
    ? mensaje
    : [
        r.nota,
        cambios
          ? "Tras aplicar la propuesta: " +
            cantidad(
              r.hallazgos.length,
              "hallazgo inicial",
              "hallazgos iniciales",
            ) +
            " y " +
            cantidad(r.pendientes.length, "pendiente", "pendientes") +
            "." +
            (r.formato ? " Incluye formato." : "")
          : "Sin cambios automáticos para este archivo.",
      ]
        .filter(Boolean)
        .join(" ");
  if (r) mostrarPropuesta();
  const restantes = el("pendientes");
  restantes.replaceChildren();
  if (r?.pendientes.length)
    restantes.append(
      texto("h3", "Revisión manual"),
      ...fichas(r.pendientes, false),
    );
  resumenProyecto();
}
function resumenProyecto() {
  const items = [...proyecto.values()];
  const completos = items.filter((i) => i.resultado);
  const total = completos.reduce((n, i) => n + i.resultado.hallazgos.length, 0);
  const fallos = items.filter((i) => i.error).length;
  const listo = !ocupado && completos.length + fallos === items.length;
  el("estado-proyecto").textContent =
    (ocupado ? "Analizando · " : "") +
    completos.length +
    " de " +
    cantidad(items.length, "archivo analizado", "archivos analizados") +
    " · " +
    cantidad(total, "hallazgo inicial", "hallazgos iniciales") +
    (fallos ? " · " + fallos + " con error de lectura o análisis" : "") +
    (omisiones.length
      ? " · " +
        cantidad(omisiones.length, "omitido", "omitidos") +
        " en la carga"
      : "");
  el("informe").disabled = !listo;
  el("parche").disabled = !listo || !completos.some((i) => i.resultado.parche);
  el("analizar").disabled = ocupado;
}
function detener() {
  clearTimeout(esperaEdicion);
  generacion++;
  cancelarTrabajo?.();
  ocupado = false;
}
function procesar(datos) {
  return new Promise((resolve, reject) => {
    trabajador ??= new Worker(new URL("./worker.mjs", import.meta.url), {
      type: "module",
    });
    const limpiar = () => {
      clearTimeout(reloj);
      cancelarTrabajo = null;
    };
    const abortar = (mensaje) => {
      limpiar();
      trabajador.terminate();
      trabajador = null;
      reject(new Error(mensaje));
    };
    const reloj = setTimeout(
      () =>
        abortar(
          "El archivo excedió el tiempo de análisis. Divídelo y vuelve a intentar.",
        ),
      120000,
    );
    cancelarTrabajo = () => abortar("Análisis interrumpido por una edición.");
    trabajador.onerror = () =>
      abortar("No se pudo iniciar el motor de análisis.");
    trabajador.onmessage = ({ data }) => {
      limpiar();
      data.error ? reject(new Error(data.error)) : resolve(data.resultado);
    };
    trabajador.postMessage(datos);
  });
}
async function analizarProyecto(soloPendientes = false) {
  detener();
  const turno = generacion;
  ocupado = true;
  for (const item of proyecto.values()) {
    if (soloPendientes && item.resultado) continue;
    item.resultado = null;
    item.error = "";
  }
  mostrarResultado();
  for (const [nombre, item] of proyecto) {
    if (soloPendientes && item.resultado) continue;
    try {
      const resultado = await procesar({ ruta: nombre, codigo: item.codigo });
      if (turno !== generacion) return;
      item.resultado = resultado;
    } catch (e) {
      if (turno !== generacion) return;
      item.error = e.message;
    }
    if (ruta === nombre) mostrarResultado();
    else resumenProyecto();
  }
  ocupado = false;
  mostrarResultado();
}
function programarRevision() {
  clearTimeout(esperaEdicion);
  esperaEdicion = setTimeout(() => analizarProyecto(true), 500);
}
function entradaVacia() {
  return (
    proyecto.size === 1 &&
    !!proyecto.values().next().value?.inicial &&
    !proyecto.values().next().value.codigo
  );
}
function quitarDemoInicial() {
  if (entradaVacia()) proyecto.clear();
  if (proyecto.size === 1 && proyecto.get(ejemplos[0].ruta)?.ejemplo)
    proyecto.delete(ejemplos[0].ruta);
}
function ejemplo(indice) {
  const e = ejemplos[indice];
  if (!proyecto.has(e.ruta)) {
    if (proyecto.size >= maxArchivos) {
      aviso("El proyecto alcanzó el límite de 64 archivos.");
      return;
    }
    carga++;
    detener();
    quitarDemoInicial();
    proyecto.set(e.ruta, archivo(e.codigo, true));
  }
  mostrarArchivo(e.ruta);
  analizarProyecto();
}
async function cargar(lista) {
  const turno = ++carga;
  const nuevos = new Map(),
    omitidos = [];
  for (const f of lista) {
    const nombre = f.webkitRelativePath || f.name;
    let razon = "";
    if (omitir(nombre)) razon = "ruta excluida";
    else if (!lenguajeDe(nombre))
      razon =
        "extensión sin analizador. Si es texto fuente, pégalo y selecciona su lenguaje";
    else if (/[\u0000-\u001f\u007f]/u.test(nombre))
      razon = "nombre no compatible";
    else if (
      nuevos.has(nombre) ||
      (proyecto.has(nombre) &&
        !entradaVacia() &&
        !(
          proyecto.size === 1 &&
          nombre === ejemplos[0].ruta &&
          proyecto.get(nombre).ejemplo
        ))
    )
      razon = "nombre ya abierto";
    else if (f.size > maxBytes) razon = "supera 192 KiB";
    else if (
      proyecto.size +
        nuevos.size -
        Number(
          entradaVacia() ||
            (proyecto.size === 1 && !!proyecto.get(ejemplos[0].ruta)?.ejemplo),
        ) >=
      maxArchivos
    )
      razon = "límite de archivos";
    else {
      try {
        const codigo = new TextDecoder("utf-8", {
          fatal: true,
          ignoreBOM: true,
        }).decode(await f.arrayBuffer());
        if (codigo.includes("\0")) razon = "contenido binario";
        else nuevos.set(nombre, archivo(codigo));
      } catch {
        razon = "lectura UTF-8 fallida";
      }
    }
    if (turno !== carga) return;
    if (razon) omitidos.push({ ruta: nombre, razon });
  }
  omisiones = omitidos;
  aviso(
    omitidos.length
      ? cantidad(omitidos.length, "archivo omitido", "archivos omitidos") +
          ". " +
          omitidos
            .slice(0, 3)
            .map((i) => i.ruta + " (" + i.razon + ")")
            .join(" · ")
      : "",
  );
  if (!nuevos.size) {
    resumenProyecto();
    return;
  }
  detener();
  quitarDemoInicial();
  for (const [nombre, item] of nuevos) proyecto.set(nombre, item);
  mostrarArchivo(nuevos.keys().next().value);
  await analizarProyecto();
}
function descargar(nombre, contenido, tipo) {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
el("informe").onclick = () => {
  const archivos = [...proyecto].map(([nombre, i]) => {
    const r = i.resultado;
    return {
      ruta: nombre,
      procedencia: { declaracion: i.origen, evidencia: i.evidencia },
      ...(r
        ? {
            idioma: r.idioma,
            motor: r.motor,
            estado: r.estado,
            hallazgos: r.hallazgos,
            pendientes: r.pendientes,
            formato: r.formato,
            nota: r.nota,
            modificado: !!r.parche,
          }
        : { error: i.error }),
    };
  });
  descargar(
    "informe-calidad.json",
    JSON.stringify({ version: 2, omitidos: omisiones, archivos }, null, 2),
    "application/json",
  );
};
el("parche").onclick = () =>
  descargar(
    "correcciones.patch",
    [...proyecto.values()].map((i) => i.resultado?.parche || "").join(""),
    "text/plain",
  );
el("descargar-codigo").onclick = () =>
  descargar(
    ruta.split("/").pop(),
    proyecto.get(ruta).resultado.propuesta,
    "text/plain;charset=utf-8",
  );
el("origen").onchange = () => {
  proyecto.get(ruta).origen = el("origen").value;
  proyecto.get(ruta).ejemplo = false;
};
el("evidencia").oninput = () => {
  proyecto.get(ruta).evidencia = el("evidencia").value;
  proyecto.get(ruta).ejemplo = false;
};
el("codigo").oninput = () => {
  carga++;
  detener();
  const item = proyecto.get(ruta);
  const valor = el("codigo").value;
  if (item.inicial) {
    const prefijo = valor.trimStart();
    const ext = /^(?:async\s+)?def\s+|^from\s+[\w.]+\s+import\b/.test(prefijo)
      ? "py"
      : /^(?:export\s+)?(?:function|const|let|var)\s+/.test(prefijo)
        ? "js"
        : /^(?:public\s+)?(?:final\s+)?class\s+\w+\s*\{/.test(prefijo)
          ? "java"
          : null;
    const nombre = ext && "entrada." + ext;
    if (nombre && nombre !== ruta && !proyecto.has(nombre)) {
      proyecto.delete(ruta);
      proyecto.set(nombre, item);
      const opcion = el("archivos").selectedOptions[0];
      opcion.value = nombre;
      opcion.textContent = nombre;
      ruta = nombre;
      el("idioma").value = lenguajeDe(nombre);
    }
  }
  const soloCRLF =
    item.codigo.includes("\r\n") && !/(^|[^\r])\n/.test(item.codigo);
  item.codigo = soloCRLF ? valor.replaceAll("\n", "\r\n") : valor;
  item.ejemplo = false;
  item.resultado = null;
  item.error = "";
  metricas();
  mostrarResultado();
  programarRevision();
};
el("codigo").onscroll = () => {
  el("lineas").scrollTop = el("codigo").scrollTop;
};
el("analizar").onclick = () => analizarProyecto();
const extensiones = {
  javascript: "js",
  jsx: "jsx",
  typescript: "ts",
  tsx: "tsx",
  python: "py",
  java: "java",
  json: "json",
};
for (const [idioma, nombre] of Object.entries(nombres))
  el("idioma").add(new Option(nombre, idioma));
el("idioma").onchange = () => {
  const nombre = ruta.replace(
    /\.[^.]+$/,
    "." + extensiones[el("idioma").value],
  );
  if (proyecto.has(nombre)) {
    el("idioma").value = lenguajeDe(ruta);
    aviso(
      "Ya existe otro archivo con ese nombre. Crea un archivo nuevo para usar ese lenguaje.",
    );
    return;
  }
  carga++;
  detener();
  const item = proyecto.get(ruta);
  item.resultado = null;
  item.error = "";
  item.ejemplo = false;
  item.inicial = false;
  proyecto.delete(ruta);
  proyecto.set(nombre, item);
  mostrarArchivo(nombre);
  programarRevision();
  aviso(
    "Archivo preparado para analizar como " + nombres[lenguajeDe(nombre)] + ".",
  );
};
el("archivos").onchange = (e) => mostrarArchivo(e.target.value);
el("vista").onchange = mostrarPropuesta;
for (const [i, e] of ejemplos.entries())
  el("ejemplos").add(new Option(e.ruta, String(i)));
el("ejemplos").onchange = (e) => {
  if (e.target.value !== "") ejemplo(Number(e.target.value));
  e.target.value = "";
};
for (const [boton, entrada] of [
  ["subir", "ficheros"],
  ["carpeta", "directorio"],
]) {
  el(boton).onclick = () => el(entrada).click();
  el(entrada).onchange = (e) => {
    const lista = Array.from(e.target.files);
    e.target.value = "";
    if (lista.length) cargar(lista);
  };
}
el("nuevo").onclick = () => {
  el("error-nombre").textContent = "";
  el("dialogo").showModal();
  el("nombre").select();
};
el("quitar").onclick = () => {
  if (proyecto.size < 2 || !confirm("¿Quitar " + ruta + " de esta sesión?"))
    return;
  carga++;
  detener();
  proyecto.delete(ruta);
  mostrarArchivo(proyecto.keys().next().value);
};
el("cancelar").onclick = () => el("dialogo").close();
el("crear").onsubmit = (e) => {
  e.preventDefault();
  const nombre = el("nombre").value.trim();
  if (
    !lenguajeDe(nombre) ||
    !/^[^/\\\u0000-\u001f]+\.[a-z0-9]+$/i.test(nombre) ||
    proyecto.has(nombre) ||
    proyecto.size >= maxArchivos
  ) {
    el("error-nombre").textContent =
      "Usa un nombre nuevo con extensión admitida y comprueba el límite de 64 archivos.";
    return;
  }
  carga++;
  detener();
  quitarDemoInicial();
  proyecto.set(nombre, archivo(""));
  el("dialogo").close();
  mostrarArchivo(nombre);
  el("codigo").focus();
};
const tabs = [...document.querySelectorAll('[role="tab"]')];
function pestana(tab) {
  for (const t of tabs) {
    const activa = t === tab;
    t.setAttribute("aria-selected", String(activa));
    t.tabIndex = activa ? 0 : -1;
    el(t.getAttribute("aria-controls")).hidden = !activa;
  }
}
for (const [i, t] of tabs.entries()) {
  t.onclick = () => pestana(t);
  t.onkeydown = (e) => {
    const siguientes = {
      ArrowRight: (i + 1) % tabs.length,
      ArrowLeft: (i + tabs.length - 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    if (!(e.key in siguientes)) return;
    e.preventDefault();
    const otro = tabs[siguientes[e.key]];
    pestana(otro);
    otro.focus();
  };
}
const solicitado = new URLSearchParams(location.search).get("ejemplo");
const ejemploSolicitado = ejemplos.findIndex((e) => e.ruta === solicitado);
if (ejemploSolicitado >= 0) ejemplo(ejemploSolicitado);
else {
  proyecto.set("entrada.py", { ...archivo(""), inicial: true });
  mostrarArchivo("entrada.py");
}
