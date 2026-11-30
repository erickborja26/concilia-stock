"""Guarda evidencia de la instancia privada del runner y aplica los criterios globales."""
import base64
import json
import os
from pathlib import Path
import sys
from urllib.parse import urlencode
from urllib.request import Request, urlopen

RAIZ = Path(__file__).resolve().parents[1]
PROYECTO = "concilia-stock"
API = "http://127.0.0.1:9000/api/"
MIN_LINEAS_CUBIERTAS = 80.0


def consultar(recurso, **parametros):
    credencial = base64.b64encode(("admin:" + os.environ["SONAR_LAB_PASSWORD"]).encode()).decode()
    url = API + recurso + "?" + urlencode(parametros)
    req = Request(url, headers={"Authorization": "Basic " + credencial})
    with urlopen(req, timeout=30) as respuesta:
        return json.load(respuesta)


def incidencias():
    resultados = []
    pagina = 1
    while True:
        datos = consultar("issues/search", componentKeys=PROYECTO, resolved="false", p=pagina, ps=100)
        resultados.extend(datos["issues"])
        if len(resultados) >= datos["paging"]["total"]:
            return resultados
        if not datos["issues"]:
            raise RuntimeError("Paginación incompleta en el informe de incidencias.")
        pagina += 1


def motivos_de_bloqueo(estado, metricas, hallazgos):
    motivos = []
    if estado != "OK":
        motivos.append("El Quality Gate de SonarQube devolvió " + estado + ".")
    if int(metricas.get("ncloc", 0)) <= 0:
        motivos.append("Falta una medición de código Java analizado.")
    cobertura = metricas.get("line_coverage")
    if cobertura is None or not MIN_LINEAS_CUBIERTAS <= float(cobertura) <= 100:
        motivos.append("Se requiere una medición de cobertura de líneas de al menos 80 %.")
    for hallazgo in hallazgos:
        alto = any(i["severity"] in {"HIGH", "BLOCKER"} and
                   i["softwareQuality"] in {"SECURITY", "RELIABILITY"} for i in hallazgo.get("impacts", []))
        clasico = (hallazgo.get("type") in {"BUG", "VULNERABILITY"} and
                   hallazgo.get("severity") in {"CRITICAL", "BLOCKER"})
        if hallazgo["rule"] == "java:S1481" or alto or clasico:
            motivos.append(f'{hallazgo["rule"]} en {hallazgo["component"]}, línea {hallazgo.get("line", "s/d")}.')
    return motivos


def main():
    meta = dict(linea.split("=", 1) for linea in
                (RAIZ / ".scannerwork/report-task.txt").read_text().splitlines() if "=" in linea)
    tarea = consultar("ce/task", id=meta["ceTaskId"])["task"]
    if tarea["status"] != "SUCCESS":
        raise RuntimeError("La tarea de SonarQube terminó con estado " + tarea["status"])
    analisis = tarea["analysisId"]
    gate = consultar("qualitygates/project_status", analysisId=analisis)["projectStatus"]
    respuesta = consultar("measures/component", component=PROYECTO, metricKeys="ncloc,line_coverage")
    metricas = {m["metric"]: m["value"] for m in respuesta["component"]["measures"] if "value" in m}
    hallazgos = incidencias()
    motivos = motivos_de_bloqueo(gate["status"], metricas, hallazgos)
    variante = os.environ.get("CASO_LAB", "base")
    calibracion_incompleta = variante == "variable" and not any(
        h["rule"] == "java:S1481" for h in hallazgos
    )
    decision = "BLOQUEADO" if motivos else "APROBADO"
    if calibracion_incompleta:
        motivos.append("El caso de calibración no produjo S1481. Revisar el perfil Java y las fuentes analizadas.")
        decision = "CONTROL INCONCLUSO"
    evidencia = {
        "commit_github": os.environ.get("GITHUB_SHA"), "variante": variante,
        "ce_task": tarea["id"], "analysis_id": analisis, "quality_gate": gate,
        "metricas_globales": metricas, "hallazgos_abiertos": hallazgos,
        "motivos_de_bloqueo": motivos, "politica_laboratorio": decision,
    }
    archivo = RAIZ / "build/informes/sonarqube.json"
    archivo.write_text(json.dumps(evidencia, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    resumen = (f'Quality Gate {gate["status"]} | Cobertura de líneas {metricas.get("line_coverage", "sin dato")} %'
               f' | Hallazgos abiertos {len(hallazgos)} | {evidencia["politica_laboratorio"]}')
    print(resumen)
    for motivo in motivos:
        print(motivo)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as salida:
            salida.write("### Resultado de SonarQube\n\n" + resumen + "\n")
            for motivo in motivos[:15]:
                salida.write(f"\n- {motivo}\n")
    return int(bool(motivos))


if __name__ == "__main__":
    sys.exit(main())
