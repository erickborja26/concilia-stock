# ConciliaStock · Laboratorio de calidad de software

Al cierre de un inventario, el encargado de almacén necesita saber **qué productos debe recontar y en qué sede**. ConciliaStock compara la exportación del sistema con el conteo físico y entrega un informe por sede y SKU. Por ejemplo, si el sistema registra 18 paquetes de café y se cuentan 15, el informe indica un faltante de 3. Si falta la fila del conteo, solicita el recuento y deja vacía la diferencia.

Este repositorio contiene la aplicación Java 21, datos de dos sedes ficticias, 28 pruebas de aceptación, dos defectos reproducibles y un flujo de GitHub Actions con **SonarQube Community Build y JaCoCo**. Los tres pilares del laboratorio se desarrollan en la [guía de trabajo y exposición](laboratorio/GUIA.md) y en los [prompts de revisión](laboratorio/PROMPTS.md).

## Sitio y artículo técnico

La [demostración interactiva](https://erickborja26.github.io/concilia-stock/) permite comparar tres casos reales del lote de ejemplo y filtrar el cierre por sede. El [artículo técnico](https://erickborja26.github.io/concilia-stock/articulo.html) explica el experimento y sus resultados. [Descargar el artículo en PDF](https://erickborja26.github.io/concilia-stock/articulo-conciliastock.pdf).

El sitio se publica desde `/docs` en la rama `main`. Para verlo localmente, ejecuta `python3 -m http.server 8000 --directory docs` y abre `http://localhost:8000/`.

## Clonar el proyecto y consultar los análisis

```shell
git clone https://github.com/erickborja26/concilia-stock.git
cd concilia-stock
```

1. Abre [Actions → Calidad de inventario](https://github.com/erickborja26/concilia-stock/actions/workflows/calidad.yml) y selecciona una ejecución. Cada envío a la rama principal analiza la versión base. El flujo también revisa las solicitudes de cambio (*pull requests*).
2. En **Artifacts**, descarga `calidad-base-…` para consultar los informes de esa ejecución. Para probar un defecto, usa **Run workflow** y selecciona `signo` o `variable`. La modificación se aplica a la copia temporal del runner.

El flujo levanta una instancia privada y temporal de SonarQube en el runner de GitHub y crea sus credenciales allí. Para esta ruta basta con GitHub Actions habilitado y acceso del runner a los registros de descarga. La guía explica cómo conservar evidencia por commit.

## Ejecutar la aplicación en tu PC

Necesitas un **JDK 21** con `java`, `javac` y `jar` en el PATH, y **Python 3.10 o posterior** para el ejecutor de pruebas. Desde la raíz, en Windows:

```powershell
py -3 scripts/verificar.py
java -jar build/concilia-stock.jar ejemplos/sistema.tsv ejemplos/fisico.tsv
$LASTEXITCODE
```

En Linux o macOS, el primer comando es `python3 scripts/verificar.py`. La aplicación y las pruebas funcionales se ejecutan sin descargar bibliotecas. La medición de cobertura y el análisis de SonarQube están integrados en Actions.

### Resultado del ejemplo

| Sede | SKU | Sistema | Físico | Diferencia | Estado |
|---|---|---:|---:|---:|---|
| CENTRO | ARR-001 | 8 | 10 | +2 | SOBRANTE |
| CENTRO | CAF-250 | 18 | 15 | -3 | FALTANTE |
| CENTRO | SAL-500 | | 4 | | NO_REGISTRADO |
| CENTRO | TE-020 | 0 | 0 | 0 | COINCIDE |
| SUR | CAF-250 | 5 | 5 | 0 | COINCIDE |
| SUR | MIE-500 | 7 | | | SIN_CONTEO |

El ejemplo produce **6 filas y 4 observaciones**. En el TSV, el número positivo se escribe como `2`. Las celdas vacías identifican datos ausentes. El informe sale por la salida estándar y el resumen por la salida de diagnóstico. [Datos de entrada](ejemplos/sistema.tsv) · [Conteo físico](ejemplos/fisico.tsv) · [Salida esperada](ejemplos/esperado.tsv)

| Código de salida | Interpretación operativa |
|---:|---|
| 0 | Cierre válido y todas las claves coinciden. |
| 1 | Cierre válido con observaciones que revisar. Es el resultado esperado para los datos de ejemplo. |
| 2 | Error de entrada, lectura, escritura o uso de la CLI. Ante una entrada inválida se rechaza el lote completo antes de emitir el informe. |

## Evidencia incluida

| Versión | Resultado funcional comprobado localmente | Evidencia |
|---|---|---|
| Base corregida | 28 de 28 pruebas correctas | [Registro base](evidencias/local/base.json) · [Informe producido](evidencias/local/cierre-observado.tsv) |
| Signo invertido | 4 fallos y 24 pruebas correctas | [Registro con el defecto](evidencias/local/signo.json) |
| Variable sin uso | 28 de 28 pruebas correctas. La regla estática que evalúa este caso es `java:S1481`. | [Registro funcional](evidencias/local/variable.json) |

El control integrado del commit `24027cf` aprobó la base con 85 de 89 líneas cubiertas (95,5 %). En la variante del signo fallaron cuatro pruebas. La variante de la variable pasó las 28 pruebas y el perfil del proyecto detectó `java:S1481` en la línea 21 de `Conciliador.java`. El archivo de resultados conserva los enlaces a las tres ejecuciones y al ensayo previo con el perfil predeterminado. [Resultados de GitHub Actions](docs/evidencia/integracion.json)

## Archivos para la revisión

| Archivo o carpeta | Qué revisar |
|---|---|
| [Código Java](src/main/java/pe/uni/inventario/) | Lectura de insumos, reglas de conciliación y CLI. |
| [Pruebas de aceptación](pruebas/test_conciliacion.py) | Entradas normales, límites, archivos inválidos, códigos de salida y salida exacta. |
| [Flujo de calidad](.github/workflows/calidad.yml) | Compilación, pruebas, cobertura, análisis Java y conservación de evidencia. |
| [Criterios y ejercicios](laboratorio/GUIA.md) | Requisitos, ejercicios con correcciones, decisión de integración y guion para clase. |
| [Prompts](laboratorio/PROMPTS.md) | Entradas, instrucciones y resultados ilustrados para los tres pilares. |
| [Plantilla de pull request](.github/PULL_REQUEST_TEMPLATE.md) | Procedencia de IA, requisito, revisión humana y vínculo con los informes del cambio. |
