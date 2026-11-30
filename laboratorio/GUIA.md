# Laboratorio · Control de calidad de un cierre de inventario

**Objetivo.** Decidir si una modificación de ConciliaStock puede integrarse al repositorio y defender esa decisión con evidencia de procedencia, comportamiento y mantenibilidad. La unidad de revisión es una versión concreta del programa, identificada por un commit en GitHub o por las huellas del código en una ejecución local.

## 1. Qué decisión debe poder tomar el almacén

El encargado compara dos fotografías del inventario tomadas en el mismo corte y en unidades equivalentes. Una fila representa el consolidado de un producto en una sede. Una diferencia conocida permite priorizar un recuento. Una clave presente solo en un archivo exige completar el conteo o investigar el registro del sistema. La aplicación genera el informe y el responsable decide cualquier ajuste de existencias.

| Requisito | Criterio observable | Prueba de referencia |
|---|---|---|
| R1 · Identidad y orden | Cruzar por **sede y SKU**. Un SKU que aparece en dos sedes conserva dos saldos. Ordenar la salida por sede y luego por SKU. | `test_sku_compartido_entre_sedes` y `test_orden_de_entrada_indiferente` |
| R2 · Diferencia física | Para claves presentes en ambos cortes, calcular **físico menos sistema**. Una diferencia negativa es un faltante, una positiva es un sobrante y cero indica coincidencia. | `test_faltante_tiene_signo_negativo`, `test_sobrante_tiene_signo_positivo` |
| R3 · Ausencia de una fila | Si falta el conteo, emitir `SIN_CONTEO`. Si falta el registro del sistema, emitir `NO_REGISTRADO`. Dejar en blanco la diferencia. Un cero explícito sí representa una medición. | `test_cero_contado_es_una_medicion`, `test_sin_conteo_aunque_sistema_sea_cero`, `test_no_registrado_aunque_conteo_sea_cero` |
| R4 · Integridad del lote | Validar ambas entradas antes de emitir el informe. Rechazar duplicados dentro de un origen, cantidades fuera del rango y archivos inválidos. El error ubica el origen y, cuando procede, la fila. | `test_duplicado_en_fisico_sin_informe_parcial`, `test_utf8_invalido`, `test_exceso_de_filas` |
| R5 · Entrega al operador | Producir TSV por la salida estándar, el resumen por la salida de diagnóstico y un código de salida interpretable por otra aplicación. | `test_cierre_completo`, `test_faltan_argumentos`, `test_cierre_vacio_valido` |

**Contrato del archivo.** TSV en UTF-8 con columnas `sede`, `sku` y `unidades` en ese orden. Se admite BOM, finales de línea LF o CRLF y última fila sin salto. La sede empieza con una letra mayúscula y tiene hasta 16 caracteres. El SKU empieza con una mayúscula o un dígito y tiene hasta 32 caracteres. Para ambos códigos, los demás caracteres permitidos son mayúsculas ASCII, dígitos y guiones. Las unidades van de 0 a 1 000 000, en representación decimal entera sin espacios ni ceros iniciales adicionales. Una cabecera sola representa un corte vacío válido. El límite por archivo es 2 MiB y 20 000 registros. Las filas se entregan en TSV con seis columnas separadas por tabuladores.

## 2. Aplicar los tres pilares al mismo cambio

| Pilar | Procedimiento | Evidencia y criterio |
|---|---|---|
| Procedencia de IA | El autor identifica el requisito, la herramienta y los archivos o métodos asistidos en la plantilla del PR. El revisor contrasta la declaración con el diff y pide explicar un caso límite. | Registrar **asistencia documentada**, **sin asistencia declarada** o **procedencia indeterminada**. La declaración registra lo reportado. Un nombre genérico o una impresión de estilo solo justifican una pregunta. |
| Errores y seguridad | Compilar con advertencias tratadas como errores. Ejecutar el JAR sobre datos válidos, inválidos y límites. Medir cobertura con JaCoCo y revisar hallazgos de fiabilidad y seguridad de SonarQube. | Guardar pruebas, cobertura y análisis. Verificar entradas acotadas, ausencia de salida parcial ante error de entrada y mensajes que no repitan filas rechazadas. Revisar manualmente los riesgos que introduzca el cambio. |
| Malas prácticas | Buscar instrucciones que no contribuyan al resultado o al diagnóstico requerido. Seguir sus usos y posibles efectos. Retirar la instrucción innecesaria, repetir pruebas y volver a analizar. | Conservar regla, ubicación, corrección y evidencia posterior. El caso de la variable funciona incluso con todas las pruebas funcionales en verde. |

La secuencia de prompts y las respuestas de referencia se encuentran en [PROMPTS.md](PROMPTS.md). El análisis estático actúa sobre Java. El producto funciona con la biblioteca estándar del JDK. Las bibliotecas de herramientas, el sistema operativo y las imágenes de CI quedan fuera del análisis del código de la aplicación. La decisión de seguridad se limita a la versión, las entradas y los controles evaluados.

## 3. Ejecutar los experimentos

Para los tres casos, abre **Actions → Calidad de inventario → Run workflow**, elige la misma rama y selecciona una variante. Todas parten del mismo código base. Conserva el número de ejecución y la variante al presentar resultados.

### Experimento A · Un faltante clasificado como sobrante

1. Ejecuta `signo`. El flujo aplica [el cambio de una línea](casos/signo.patch) en la copia temporal. La expresión pasa de `fisico - sistema` a `sistema - fisico`.
2. Busca `test_faltante_tiene_signo_negativo` en el registro. Para 18 unidades registradas y 15 contadas, el resultado defectuoso pasa a **+3, SOBRANTE**. El requisito R2 exige **−3, FALTANTE**.
3. El ensayo local registró **4 fallos de 28**. Fallaron las pruebas de faltante, sobrante, cero contado y cierre completo. Una comparación de «hay diferencia» habría dejado pasar la inversión. El test comprueba el signo y el estado.
4. Ejecuta `base` para verificar la corrección. El resultado local sobre esa versión fue **28/28**. En Actions el paso de SonarQube se inicia después de aprobar los controles funcionales. [Ejecución defectuosa](../evidencias/local/signo.json) · [Versión corregida](../evidencias/local/base.json)

### Experimento B · Una variable que las pruebas no detectan

1. Ejecuta `variable`. [El parche](casos/variable.patch) agrega `int conteoParaAuditoria = fisico;` al cálculo del balance. El valor ya está validado y la variable nunca se lee ni se persiste.
2. Las **28 pruebas funcionales pasaron localmente**. En Actions abre `sonarqube.json` y busca la regla `java:S1481`, el archivo `Conciliador.java` y la línea indicada por el analizador. Ese hallazgo bloquea la política del laboratorio.
3. La corrección consiste en eliminar la declaración. Vuelve a ejecutar `base` y compara la misma regla, el resultado de las pruebas y el informe del cierre. Si el analizador no emite la regla en el caso de control, el flujo registra el control como inconcluso. [Evidencia funcional del caso](../evidencias/local/variable.json)

### Experimento C · Un lote inválido que no debe producir ajustes

Ejecuta en la raíz:

```shell
java -jar build/concilia-stock.jar ejemplos/sistema.tsv ejemplos/duplicado.tsv
```

El conteo repite una clave en la fila 3. La aplicación devuelve **2**, identifica el origen físico y deja vacía la salida del informe. Una sobreescritura silenciosa del primer registro habría ocultado el duplicado. `test_duplicado_en_fisico_sin_informe_parcial` comprueba los tres efectos. La prueba del máximo de filas verifica también que el límite permita exactamente 20 000 registros.

### Repetir el ciclo en una copia local

En una copia limpia del repositorio, estas órdenes reproducen la regresión de signo y su corrección. En Windows, reemplaza `python3` por `py -3`. El primer verificador termina con error porque encuentra las cuatro regresiones. La orden de reversión retira únicamente el parche aplicado.

```shell
git apply laboratorio/casos/signo.patch
python3 scripts/verificar.py
git apply -R laboratorio/casos/signo.patch
python3 scripts/verificar.py
```

## 4. Decidir si se puede integrar

El flujo se ejecuta en cada envío a la rama predeterminada, en cada PR y bajo demanda. Con la instancia temporal, cada análisis evalúa una única copia del proyecto y se conservan los resultados en el artefacto de GitHub. El **Quality Gate** es el veredicto del servidor. La **política del laboratorio** añade comprobaciones sobre el código completo para que el primer análisis también sea informativo. En cada ejecución el script copia el perfil Java predeterminado, activa la regla `java:S1481` y asigna ese perfil al proyecto. La calibración publicada permite comparar qué informó cada perfil. [Resultados del experimento](../docs/evidencia/integracion.json)

| Control | Condición de aceptación |
|---|---|
| Compilación y pruebas | JAR construido y todas las pruebas de aceptación aprobadas. Si falla un control, la ejecución queda roja. |
| Medición efectiva | Archivo de cobertura generado por JaCoCo, tarea de análisis completada y cantidad de líneas Java analizadas mayor que cero. |
| SonarQube | Quality Gate `OK` y cobertura global de **líneas ≥ 80 %**. Es un umbral adoptado para este laboratorio. |
| Hallazgos bloqueantes | Cero incidencias abiertas de `java:S1481`. Cero hallazgos abiertos de seguridad o fiabilidad de impacto alto o bloqueante, o sus equivalentes críticos y bloqueantes en el esquema clásico. |
| Revisión humana | Identificar la procedencia y resolver hallazgos con el requisito y la evidencia. Para riesgos fuera del alcance del analizador, registrar la evaluación del responsable. |

Un fallo de descarga, de arranque del servidor o de acceso a la API interrumpe el control. Para distinguirlo de un defecto del producto, revisar el primer paso fallido. Las incidencias que SonarQube reporta requieren interpretación en su contexto. La cobertura indica qué líneas se ejercitaron. La comprobación del resultado esperado aporta la evidencia de comportamiento.

**Evidencia de Actions.** En la página de la ejecución, descarga `calidad-<variante>-<run-id>-<intento>`. `pruebas.json` enumera los casos, estados, variante y huella del JAR. `jacoco.xml` y `cobertura/index.html` contienen las medidas del ensayo. `sonarqube.json` identifica la tarea y el análisis con sus métricas, incidencias, motivos y veredicto. Si la prueba funcional bloquea el flujo, el artefacto conserva los informes que alcanzó a generar. La retención solicitada es de 14 días. Para aplicar la decisión de CI en un repositorio compartido, el administrador puede marcar el check **Pruebas y SonarQube** como obligatorio en las reglas de la rama.

**Uso en un equipo con un servidor permanente.** La instancia del laboratorio usa una base embebida de evaluación y se elimina al terminar el trabajo de Actions. Para conservar tendencias y abrir el tablero entre versiones, se usa un servidor persistente con una base compatible, el mismo `sonar.projectKey` y un token de análisis limitado al proyecto. La configuración del [scanner](../sonar-project.properties) y la generación del XML de JaCoCo son reutilizables. [Instalación oficial de Community Build](https://docs.sonarsource.com/sonarqube-community-build/server-installation/from-docker-image/installation-overview)

## 5. Exposición en tres minutos

| Tiempo | Qué mostrar | Qué explicar |
|---|---|---|
| 0:00–0:35 | La fila de café en el [cierre observado](../evidencias/local/cierre-observado.tsv) | «El almacén registró 18 y contó 15. Debe investigar 3 unidades faltantes. Si faltara la fila del conteo, la aplicación pediría verificar ese producto». |
| 0:35–1:00 | Plantilla de PR y prompt de procedencia | «Registramos qué parte se generó con IA, la contrastamos con el cambio y pedimos explicar el caso del cero. Si el historial es insuficiente, la procedencia queda indeterminada». |
| 1:00–1:50 | [Las cuatro pruebas fallidas](../evidencias/local/signo.json) y la corrección en `Conciliador.java` | «Invertir la resta cambia la decisión del almacén. La prueba compara tanto la cantidad como el estado. Con la corrección vuelven a pasar las 28 pruebas». |
| 1:50–2:35 | [Variable sin uso](casos/variable.patch) y artefacto de Actions de la variante | «Las 28 pruebas pasaron con la variable. El control estático revisa si alguien lee el valor. En el informe de mi ejecución puedo enseñar la regla, el archivo y la línea». |
| 2:35–3:00 | Resumen y artefacto de la ejecución base | «Decidimos con el resultado funcional, la cobertura medida, los hallazgos pendientes y la explicación del cambio». |

## Fundamento y fuentes

- NIST SSDF 1.1 propone revisar el código y probar el software ejecutable en las prácticas PW.7 y PW.8. El laboratorio conserva ambos tipos de evidencia. [NIST SP 800-218](https://csrc.nist.gov/pubs/sp/800/218/final)
- Suh y colaboradores documentan limitaciones de generalización en detectores de código generado por IA. La metodología usa declaración, registros y revisión de comprensión para atribuir asistencia. [Estudio empírico](https://arxiv.org/abs/2411.04299)
- SonarQube Community Build calcula el Quality Gate en el servidor e importa la cobertura Java generada por JaCoCo. Se captura el resultado asociado al análisis de cada ejecución. [Análisis](https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/analysis-overview) · [Cobertura Java](https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/test-coverage/java-test-coverage) · [JaCoCo](https://www.jacoco.org/jacoco/)
- Los artefactos de Actions permiten conservar resultados del proceso de construcción y de pruebas. [Documentación de GitHub](https://docs.github.com/en/actions/tutorials/store-and-share-data)
