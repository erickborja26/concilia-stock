"""Ejecuta SonarQube y SonarScanner en Docker Compose para un proyecto local."""
import argparse
import getpass
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

BASE = Path(__file__).resolve().parent
HOST = "http://127.0.0.1:9000"


def compose(*argumentos, entorno=None):
    subprocess.run(["docker", "compose", "-f", str(BASE / "compose.yaml"), *argumentos],
                   cwd=BASE, env=entorno, check=True)


def consultar(recurso, token=None, **params):
    url = HOST + "/api/" + recurso + "?" + urlencode(params)
    headers = {"Authorization": "Bearer " + token} if token else {}
    with urlopen(Request(url, headers=headers), timeout=20) as respuesta:
        return json.load(respuesta)


def esperar_servidor():
    limite = time.monotonic() + 420
    while time.monotonic() < limite:
        try:
            if consultar("system/status").get("status") == "UP":
                return
        except (URLError, TimeoutError, ValueError):
            pass
        time.sleep(3)
    raise RuntimeError("SonarQube aún no responde. Revisa Docker y los registros con el comando registros.")


def analizar(args):
    carpeta = Path(args.carpeta).expanduser().resolve(strict=True)
    if not carpeta.is_dir():
        raise ValueError("La entrada debe ser una carpeta.")
    if not re.fullmatch(r"[a-zA-Z0-9_.:-]+", args.clave) or args.clave.isdigit():
        raise ValueError("Usa una clave de proyecto válida que contenga algún carácter distinto de un dígito.")
    parametros = ["-Dproject.settings=/opt/cc-scanner.properties", "-Dsonar.projectKey=" + args.clave]
    if args.binarios_java:
        clases = (carpeta / args.binarios_java).resolve(strict=True)
        if not clases.is_dir() or not clases.is_relative_to(carpeta) or not any(clases.rglob("*.class")):
            raise ValueError("La ruta de binarios debe contener clases .class dentro del proyecto.")
        parametros.append("-Dsonar.java.binaries=" + clases.relative_to(carpeta).as_posix())
    token = os.getenv("SONAR_TOKEN") or getpass.getpass("Token de usuario de la instancia local: ").strip()
    if not token:
        raise ValueError("Se requiere un token local.")
    with tempfile.TemporaryDirectory() as temporal:
        meta = Path(temporal) / "meta"
        meta.mkdir()
        meta.chmod(0o777)  # El contenedor escribe aquí con su propio UID, dentro del directorio privado.
        entorno = dict(os.environ, SONAR_TOKEN=token, CC_FUENTES=str(carpeta), CC_META=str(meta), CC_META_LECTURA="false")
        compose("run", "--rm", "--no-deps", "-T", "-e", "SONAR_TOKEN", "scanner", *parametros, entorno=entorno)
        datos = dict(linea.split("=", 1) for linea in (meta / "report-task.txt").read_text().splitlines() if "=" in linea)
    limite = time.monotonic() + 600
    while time.monotonic() < limite:
        tarea = consultar("ce/task", token, id=datos["ceTaskId"])["task"]
        if tarea["status"] == "SUCCESS":
            break
        if tarea["status"] in {"FAILED", "CANCELED"}:
            raise RuntimeError("La tarea del servidor terminó con estado " + tarea["status"])
        time.sleep(2)
    else:
        raise RuntimeError("Tiempo agotado esperando el análisis. Revisa el panel local.")
    gate = consultar("qualitygates/project_status", token, analysisId=tarea["analysisId"])["projectStatus"]
    panel = HOST + "/dashboard?" + urlencode({"id": args.clave})
    informe = {"proyecto": args.clave, "tarea": datos["ceTaskId"], "analisis": tarea["analysisId"],
               "qualityGate": gate, "panel": panel}
    destino = Path(args.informes)
    destino.mkdir(parents=True, exist_ok=True)
    archivo = destino / (tarea["analysisId"] + ".json")
    archivo.write_text(json.dumps(informe, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("Quality Gate:", gate["status"], "\nPanel:", panel, "\nInforme:", archivo.resolve())
    return 0 if gate["status"] == "OK" else 1


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="comando", required=True)
    for nombre in ("iniciar", "detener", "registros"):
        sub.add_parser(nombre)
    scan = sub.add_parser("analizar", help="analizar una carpeta con el SonarScanner oficial")
    scan.add_argument("carpeta", nargs="?", default=str(BASE / "ejemplo"))
    scan.add_argument("--clave", default="codigo-claro-demo")
    scan.add_argument("--binarios-java", help="directorio de clases compiladas relativo al proyecto")
    scan.add_argument("--informes", default="informes-sonar")
    args = parser.parse_args()
    if args.comando == "analizar":
        return analizar(args)
    if args.comando == "iniciar":
        compose("up", "-d", "sonarqube")
        esperar_servidor()
        print("SonarQube disponible en", HOST)
    elif args.comando == "detener":
        compose("down")
    else:
        compose("logs", "--tail", "100", "sonarqube")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except HTTPError as error:
        print(f"SonarQube respondió HTTP {error.code}. Revisa el token y los permisos del proyecto.", file=sys.stderr)
    except (OSError, ValueError, RuntimeError, subprocess.CalledProcessError, KeyError) as error:
        print("No se completó la operación:", error, file=sys.stderr)
    sys.exit(2)
