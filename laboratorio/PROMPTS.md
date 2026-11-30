# Prompts para revisar un cambio de ConciliaStock

Aplicar los tres prompts al mismo cambio. Usar el identificador de la ejecución y el diff real de la variante. Adjuntar únicamente la evidencia disponible. Cada revisor devuelve una decisión que otro integrante pueda comprobar con un archivo, prueba o informe.

## 1. Procedencia y generación alineada al proyecto

```text
Actúa como revisor de procedencia de ConciliaStock (Java 21).
Recibes [requisito], [diff], [declaración del autor] y [registro de asistencia disponible].
1. Enumera archivo, método, aporte declarado de la herramienta y evidencia que lo respalda.
2. Clasifica el cambio: asistencia documentada, sin asistencia declarada o procedencia
   indeterminada. Si la documentación es insuficiente o se contradice, explica qué falta.
3. Formula dos preguntas sobre decisiones observables. Incluye un caso límite.
4. Si se pide generar una corrección, usa el vocabulario de sede, SKU, conteo y sistema.
   Conserva el contrato TSV y limita el cambio al requisito. Justifica cada función nueva.
   Declara qué fragmento propusiste y qué debe validar el revisor.
Entrega un registro con estado, evidencia, dudas y revisión pendiente. Sustenta cualquier
atribución de IA con la declaración o el historial. El estilo, por sí solo, es un indicio.
```

**Aplicación a esta entrega.** El usuario planteó los tres pilares y pidió un proyecto publicable. ChatGPT/Codex generó el código Java de la versión inicial, las pruebas, los dos parches didácticos, la configuración de CI y los textos del laboratorio. La procedencia inicial se registra como **asistencia documentada**. El registro local acredita ejecución de pruebas. La decisión de integrar un PR corresponde a su revisor.

**Prueba de comprensión.** «¿Por qué el conteo explícito de cero para 7 unidades registradas produce −7, mientras que una fila ausente deja la diferencia vacía?» y «¿Qué pasaría con el mismo SKU en dos sedes si quitamos sede de la clave?». Para un archivo ajeno sin historial ni declaración, la salida correcta del prompt es **procedencia indeterminada**.

**Por qué funciona.** La declaración delimita el aporte atribuido y el diff localiza el fragmento. Las preguntas permiten valorar si el responsable entiende las consecuencias. Esta combinación evita asignar porcentajes de autoría a partir de nombres o del formato del código.

## 2. Errores, límites y seguridad

```text
Revisa [requisito R1–R5], [diff], [pruebas.json], [ejemplo de entrada y salida]
y, si ya están disponibles, [jacoco.xml] y [sonarqube.json].
Reconstruye un caso normal, uno de frontera y uno inválido. Para cada uno indica entrada,
salida esperada, código de salida y prueba existente o propuesta. Comprueba el signo,
la diferencia entre ausencia y cero, los duplicados y los límites del archivo.
Examina los hallazgos defensivos de seguridad y fiabilidad dentro del cambio. Para cada
uno entrega regla o síntoma, archivo y línea/método, impacto, corrección y verificación.
Etiqueta cada afirmación como comprobada, hipótesis o pendiente de ejecución.
Si falta un informe, identifica el paso que lo produce. La cobertura y el resultado
del Quality Gate se leen del informe de esa ejecución. Finaliza con la decisión de integración.
```

**Aplicación al caso signo.** R2, método `Balance.comparar`. Para CENTRO/CAF-250, el par 18 y 15 exige −3/FALTANTE. La variante devuelve +3/SOBRANTE. Las pruebas del signo y del cierre confirman el defecto. Se bloquea el cambio, se restaura `fisico - sistema` y se repiten las 28 pruebas. Como control de entrada, el duplicado en la fila 3 del conteo produce código 2 y salida de informe vacía. [Evidencia defectuosa](../evidencias/local/signo.json) · [Evidencia corregida](../evidencias/local/base.json)

**Por qué funciona.** La tabla de casos obliga a especificar el resultado que el negocio necesita. El oráculo incluye signo, estado y código de salida. Las etiquetas de evidencia permiten distinguir un problema reproducido de una posibilidad sugerida por la IA.

## 3. Malas prácticas y corrección mínima

```text
Actúa como revisor de mantenibilidad. Recibes [requisito], [diff], [referencias de cada
símbolo], [pruebas.json] y [hallazgos de SonarQube disponibles].
Revisa variables sin leer o sin inicializar, instrucciones inalcanzables, duplicación,
mensajes sin destinatario y funciones cuyo único efecto es reenviar un valor. Por cada
candidato explica dónde se escribe y se lee, qué efecto observable tiene y qué usuario
o contrato depende de ese efecto. Comprueba efectos secundarios antes de sugerir eliminarlo.
Entrega una tabla con ubicación, evidencia, decisión mantener/corregir, cambio mínimo y
prueba posterior. Cita los identificadores reales del analizador. Etiqueta como
regla esperada cualquier hallazgo que todavía no tenga informe asociado.
```

**Aplicación al caso variable.** `conteoParaAuditoria` recibe el conteo en una rama que ya verificó su presencia. No hay lecturas posteriores ni salida de auditoría. Basta con eliminar la declaración y repetir el cierre. El contrato observable se mantiene y las pruebas de las dos versiones arrojan 28/28. La regla estática esperada es `java:S1481`. Su confirmación debe leerse en el JSON del análisis correspondiente. En cambio, `celda` sí expresa una decisión del contrato TSV al representar una cantidad ausente como campo vacío. [Parche revisado](casos/variable.patch) · [Registro funcional](../evidencias/local/variable.json)

**Por qué funciona.** Seguir el flujo del dato obliga a justificar la eliminación. Conservar el efecto observable protege funciones pequeñas que sí cumplen una responsabilidad.
