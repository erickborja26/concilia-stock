# Código Claro

Analizador y corrector de código que funciona en GitHub Pages. Pega una fuente, selecciona el lenguaje o carga una carpeta. El navegador analiza cada archivo, prepara un parche y vuelve a revisar la propuesta. Puedes descargar el código, el parche del proyecto y un informe JSON con las reglas y posiciones antes y después.

**[Abrir Código Claro](https://erickborja26.github.io/concilia-stock/) · [Leer el artículo del proyecto](https://erickborja26.github.io/concilia-stock/articulo.html)**

| Entrada | Herramientas |
| --- | --- |
| JavaScript, JSX, TypeScript, TSX, JSON | Biome 2.6.9 en WebAssembly con el perfil recomendado |
| Python | Ruff 0.17.6 en WebAssembly con las familias E4, E7, E9, F, B, S y SIM |
| Java | Lezer, reglas estructurales de Código Claro y el complemento Java 2.6.7 de Prettier |

Los motores y sus licencias se distribuyen en el mismo sitio. El código se procesa en la pestaña, sin ejecutar las fuentes ni enviarlas a una API. Los proyectos permanecen en memoria hasta que se cierra o recarga la página. Límite de 64 archivos UTF-8 de 192 KiB por archivo. La carga inicial descarga el motor del lenguaje seleccionado.

## Probar con código real

1. Pega código en el editor vacío. El análisis se actualiza tras una pausa. Para nombrar otro archivo, abre **Nuevo**. El selector del editor permite cambiar de lenguaje. También puedes cargar archivos o una carpeta.
2. Selecciona **Analizar proyecto**. Una ubicación en **Hallazgos** selecciona el fragmento correspondiente del original.
3. Consulta **Corrección** para revisar los cambios y lo que queda pendiente. Descarga el archivo o el parche completo. El JSON conserva el diagnóstico por archivo y la procedencia que el usuario haya documentado.
4. Valida los cambios aceptados con las pruebas y el compilador de tu proyecto. La revisión estática trabaja por archivo. La cobertura de pruebas, las dependencias externas y los contratos de negocio requieren el entorno del proyecto.

**[Ejemplo reproducible en Python](https://erickborja26.github.io/concilia-stock/?ejemplo=informe.py).** La propuesta retira un prefijo de cadena innecesario y un punto y coma. El nombre sin definir queda marcado con F821 para revisión. El inventario Java es otro ejemplo editable. El artículo distingue sus resultados históricos con SonarQube de los motores que utiliza hoy la página.

## Distribución local con SonarQube

**[Descargar el ZIP completo](https://github.com/erickborja26/concilia-stock/archive/refs/heads/main.zip)**. Extráelo y abre una terminal en la carpeta que contiene `docs` y `local`. El editor ya está compilado. Para el análisis de proyectos con SonarQube usa Python 3.9+, Docker con Compose v2 y la [guía de inicio](local/LEEME.md). Incluye el ejemplo Java/Python, el comando para analizar otra carpeta y el informe del Quality Gate. El [artículo](https://erickborja26.github.io/concilia-stock/articulo.html) explica el diseño, los resultados medidos y las limitaciones.

## Consola y desarrollo

Con Node.js 20 o posterior:

```sh
npm ci --ignore-scripts
npm test
npm run build
node scripts/analizar.mjs /ruta/al/proyecto
node scripts/analizar.mjs /ruta/al/proyecto --json > informe.json
node scripts/analizar.mjs /ruta/al/proyecto --patch > correcciones.patch
python3 -m http.server 8000 --directory docs
```

Abre el puerto 8000 para usar el sitio local. La CLI comparte el analizador de la página y conserva intactos los originales. Guarda las salidas fuera de la carpeta examinada. El código de salida es 0 sin hallazgos iniciales, 1 con hallazgos y 2 cuando el análisis queda incompleto. El formato por sí solo no cuenta como hallazgo.

Pages publica `main/docs`. El comando de compilación empaqueta el analizador y comprime los módulos WebAssembly de las versiones fijadas en `package-lock.json`. La rama de publicación `publicar/motores-web` permite reconstruir y guardar esos archivos mediante Actions. La verificación de `main` ejecuta las pruebas, reconstruye el sitio y comprueba que el motor coincida con el publicado.
