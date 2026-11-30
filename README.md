# Código Claro

Analizador estático de código para el laboratorio de calidad de software. Abre un archivo o una carpeta de cualquier dominio o pega un fragmento. El motor local revisa JavaScript, JSX, TypeScript, TSX, Python, Java y JSON. La página y la consola usan las mismas reglas. El nombre histórico del repositorio conserva la URL del laboratorio.

**[Abrir el analizador](https://erickborja26.github.io/concilia-stock/) · [Leer la metodología y los tres prompts](https://erickborja26.github.io/concilia-stock/articulo.html)**

## Usar el laboratorio

1. Abre un ejemplo o carga tus fuentes en texto UTF-8. Para pegar un fragmento, pulsa **Nuevo** y usa la extensión correspondiente.
2. Pulsa **Analizar proyecto**. Selecciona un archivo y pulsa la ubicación de un hallazgo para encontrarlo en el editor.
3. En **Procedencia IA**, documenta el alcance de la asistencia y su evidencia. El estado inicial de una fuente externa es indeterminado.
4. Abre **Corrección** para comparar el diff y el código propuesto. Revisa los casos que requieren criterio humano. Descarga el archivo, un parche del proyecto o el informe JSON con las observaciones antes y después.
5. Aplica los cambios revisados en una copia o rama del proyecto y ejecuta sus pruebas de confianza. Registra el requisito, la salida esperada y observada, la revisión de seguridad y la decisión de integración.

El navegador mantiene el proyecto en memoria hasta que se cierra o recarga la pestaña. Los límites son 64 archivos y 192 KiB por archivo. Se omiten extensiones ajenas, dependencias y carpetas comunes de compilación. Para carpetas, los nombres del informe web conservan la carpeta seleccionada como prefijo.

## Consola y reproducción

Requiere Node.js 20 o posterior. Desde un clon del repositorio:

```sh
npm ci --ignore-scripts
npm test
npm run build
node scripts/analizar.mjs /ruta/al/proyecto
node scripts/analizar.mjs /ruta/al/proyecto --json > informe.json
node scripts/analizar.mjs /ruta/al/proyecto --patch > correcciones.patch
```

Guarda las salidas fuera de la carpeta analizada para evitar incluirlas en el siguiente análisis. La consola no modifica los originales. El código de salida es 0 cuando no hay hallazgos iniciales, 1 cuando hay hallazgos y 2 ante un análisis incompleto o una entrada no válida. Un ajuste de formato por sí solo no genera un hallazgo. La CLI usa rutas relativas a la raíz indicada y omite enlaces simbólicos. Para validar el parche en esa raíz, usa `git apply --check /ruta/correcciones.patch`. Para la vista web, las rutas del parche de carpeta comienzan con el directorio seleccionado.

`docs/` es la raíz publicada en GitHub Pages desde `main`. Para servir la misma página localmente, ejecuta `python3 -m http.server 8000 --directory docs`. El bundle y los avisos de licencias de `docs/motor/` se generan mediante `npm run build`. La integración continua ejecuta la suite y comprueba que los archivos generados coincidan con los publicados.

## Cobertura de las reglas

| Regla           | Evidencia que busca                                                                               | Tratamiento                                                                                                           |
| --------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| SIN-01          | Recuperación de error en el árbol sintáctico o documento JSON inválido                            | Bloquea la reescritura                                                                                                |
| ERR-01          | Operación entre literales numéricos con denominador cero                                          | Revisar resultado, excepción o valor no finito según el lenguaje                                                      |
| ERR-02          | Clave repetida en el mismo objeto JSON, incluso si usa escapes                                    | Elegir el valor correcto                                                                                              |
| ERR-03          | Lista, conjunto o diccionario predeterminado en un parámetro Python                               | Verificar el contrato entre llamadas                                                                                  |
| ERR-04          | Declaración local simple y retorno inmediato sin inicialización en JS/TS o Java                   | Inicializar de acuerdo con el contrato                                                                                |
| SEG-01 a SEG-03 | Llamada directa a eval o exec, asignación a innerHTML o llamada Java Runtime.getRuntime().exec    | Verificar el flujo de datos y decidir la mitigación                                                                   |
| CAL-01          | Ternario que devuelve los literales verdadero/falso a partir de una comparación booleana admitida | Simplificación estructural y segundo análisis                                                                         |
| CAL-02          | Variable local simple sin otra referencia visible en la función                                   | Eliminación conservadora de locales literales antes de un retorno en JS/TS y Java. Los demás casos requieren revisión |
| CAL-03          | Igualdad o desigualdad con conversión implícita en JavaScript/TypeScript                          | Verificar tipos y pruebas antes de cambiar el operador                                                                |
| CAL-04          | Captura vacía en Java/JS/TS o captura general sin tipo en Python                                  | Revisar política de recuperación                                                                                      |

El análisis no ejecuta el código cargado. La procedencia se documenta mediante declaración y respaldo. La inspección por archivo cubre patrones concretos y puede producir falsos positivos y negativos. La compilación, la verificación de tipos, las dependencias, los flujos entre archivos y las pruebas de comportamiento se validan en el entorno del proyecto.

Los ejemplos web de calificaciones, reservas, tarifas y preferencias y las pruebas de regresión permiten reproducir el método sin depender de un inventario. La [guía del laboratorio](docs/articulo.html) incluye los prompts completos, el fundamento de cada uno y los criterios para revisar e integrar cambios.
