const seccion = document.querySelector("#revision-ia");
const estado = seccion.querySelector('[role="status"]');

for (const boton of seccion.querySelectorAll("[data-copiar]")) {
  boton.hidden = false;
  boton.addEventListener("click", async () => {
    const bloque = document.getElementById(boton.dataset.copiar);
    const titulo = boton.textContent.replace("Copiar ", "");
    const texto = Array.from(
      bloque.querySelectorAll("p"),
      (p) => p.innerText,
    ).join("\n\n");
    try {
      await navigator.clipboard.writeText(texto);
      estado.textContent = "Se copió el " + titulo + ".";
    } catch {
      const rango = document.createRange();
      rango.selectNodeContents(bloque);
      const seleccion = window.getSelection();
      seleccion.removeAllRanges();
      seleccion.addRange(rango);
      estado.textContent =
        "El " +
        titulo +
        " está seleccionado. Usa la opción Copiar de tu dispositivo.";
    }
    boton.after(estado);
  });
}
