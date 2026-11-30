"use strict";

const escenarios = {
  faltante: { clave: "CENTRO / CAF-250", sistema: 18, fisico: 15, diferencia: "−3",
    descripcion: "18 posiciones de inventario. Hay 15 cajas y 3 posiciones vacías." },
  sobrante: { clave: "CENTRO / ARR-001", sistema: 8, fisico: 10, diferencia: "+2",
    descripcion: "Diez cajas contadas. Ocho corresponden al registro y dos cajas verdes representan el sobrante." },
  "sin-conteo": { clave: "SUR / MIE-500", sistema: 7, fisico: "—", diferencia: "—",
    descripcion: "Siete posiciones registradas con signo de interrogación. Falta el conteo físico y la diferencia queda pendiente." }
};

const botones = [...document.querySelectorAll("[data-case]")];
const imagen = document.querySelector("#case-img");
function mostrarCaso(clave) {
  const caso = escenarios[clave];
  imagen.src = "assets/" + clave + ".webp";
  imagen.alt = caso.descripcion;
  document.querySelector("#case-sku").textContent = caso.clave;
  document.querySelector("#case-sistema").textContent = caso.sistema;
  document.querySelector("#case-fisico").textContent = caso.fisico;
  document.querySelector("#case-delta").textContent = caso.diferencia;
  document.querySelector("#case-desc").textContent = caso.clave + ". " + caso.descripcion;
  for (const boton of botones) {
    boton.setAttribute("aria-pressed", String(boton.dataset.case === clave));
  }
}
for (const boton of botones) {
  boton.addEventListener("click", () => mostrarCaso(boton.dataset.case));
}

const sede = document.querySelector("#sede");
const filtro = document.querySelector("#only");
const filas = [...document.querySelectorAll("#data-rows tr")];
function filtrar() {
  const observaciones = filtro.getAttribute("aria-pressed") === "true";
  let visibles = 0;
  for (const fila of filas) {
    const sedeCorrecta = !sede.value || fila.dataset.sede === sede.value;
    const estadoCorrecto = !observaciones || fila.dataset.estado !== "COINCIDE";
    fila.hidden = !(sedeCorrecta && estadoCorrecto);
    if (!fila.hidden) visibles++;
  }
  document.querySelector("#row-count").textContent = visibles + " de " + filas.length + " filas";
  document.querySelector("#empty").hidden = visibles !== 0;
}
sede.addEventListener("change", filtrar);
filtro.addEventListener("click", () => {
  filtro.setAttribute("aria-pressed", String(filtro.getAttribute("aria-pressed") !== "true"));
  filtrar();
});
