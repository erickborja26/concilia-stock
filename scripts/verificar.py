"""Compila el JAR y ejecuta las pruebas de aceptación. Requiere JDK 21 y Python 3.10+."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import unittest

RAIZ = Path(__file__).resolve().parents[1]
BUILD = RAIZ / "build"
CLASES = BUILD / "classes"
INFORMES = BUILD / "informes"


class Resultado(unittest.TextTestResult):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.casos = []

    def startTest(self, test):
        self.casos.append(test)
        super().startTest(test)


def compilar():
    if not all(shutil.which(herramienta) for herramienta in ("java", "javac", "jar")):
        raise SystemExit("Instala un JDK 21 completo y agrega su carpeta bin al PATH.")
    if CLASES.exists():
        shutil.rmtree(CLASES)
    CLASES.mkdir(parents=True)
    fuentes = sorted((RAIZ / "src/main/java").rglob("*.java"))
    subprocess.run(["javac", "--source", "21", "--target", "21", "-encoding", "UTF-8", "-g", "-Xlint:all",
                    "-Werror", "-d", str(CLASES), *map(str, fuentes)], check=True)
    # Una fecha fija elimina diferencias de empaquetado debidas a marcas de tiempo.
    subprocess.run(["jar", "--create", "--file", str(BUILD / "concilia-stock.jar"),
                    "--date=2024-01-01T00:00:00Z", "--main-class", "pe.uni.inventario.Aplicacion",
                    "-C", str(CLASES), "."], check=True)


def pruebas():
    suite = unittest.defaultTestLoader.discover(str(RAIZ / "pruebas"), pattern="test_*.py")
    resultado = unittest.TextTestRunner(verbosity=2, resultclass=Resultado).run(suite)
    fallos = {str(test): detalle for test, detalle in resultado.failures + resultado.errors}
    casos = []
    for test in resultado.casos:
        problemas = [detalle for nombre, detalle in fallos.items()
                     if nombre == str(test) or nombre.startswith(str(test) + " ")]
        casos.append({"prueba": test.id(), "resultado": "FALLO" if problemas else "OK"})
    version = subprocess.check_output(["java", "--version"], text=True).splitlines()[0]
    informe = {
        "java": version, "variante": os.environ.get("CASO_LAB", "base"),
        "commit_github": os.environ.get("GITHUB_SHA"),
        "sha256_jar": hashlib.sha256((BUILD / "concilia-stock.jar").read_bytes()).hexdigest(),
        "ejecutadas": resultado.testsRun, "correctas": sum(c["resultado"] == "OK" for c in casos),
        "exito": resultado.wasSuccessful() and resultado.testsRun > 0,
        "casos": casos, "detalles_fallos": fallos,
    }
    (INFORMES / "pruebas.json").write_text(json.dumps(informe, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return informe["exito"]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--jacoco", type=Path, metavar="LIB", help="carpeta lib de JaCoCo con el agente y la CLI")
    args = parser.parse_args()
    os.environ.pop("CONCILIA_JACOCO", None)
    if args.jacoco:
        lib = args.jacoco.resolve()
        if not all((lib / jar).is_file() for jar in ("jacocoagent.jar", "jacococli.jar")):
            parser.error("La carpeta indicada debe contener jacocoagent.jar y jacococli.jar.")
        os.environ["CONCILIA_JACOCO"] = str(lib / "jacocoagent.jar")
    if INFORMES.exists():
        shutil.rmtree(INFORMES)
    INFORMES.mkdir(parents=True)
    (BUILD / "jacoco.exec").unlink(missing_ok=True)
    (BUILD / "concilia-stock.jar").unlink(missing_ok=True)
    compilar()
    exito = pruebas()
    if args.jacoco:
        subprocess.run(["java", "-jar", str(lib / "jacococli.jar"), "report", str(BUILD / "jacoco.exec"),
                        "--classfiles", str(CLASES), "--sourcefiles", str(RAIZ / "src/main/java"),
                        "--encoding", "UTF-8", "--xml", str(INFORMES / "jacoco.xml"),
                        "--html", str(INFORMES / "cobertura")], check=True)
    return 0 if exito else 1


if __name__ == "__main__":
    sys.exit(main())
