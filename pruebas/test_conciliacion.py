"""Pruebas de aceptación contra la misma interfaz que utiliza el operador."""
import os
import subprocess
import tempfile
import unittest
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
CAB = "sede\tsku\tunidades\n"
SALIDA = "sede\tsku\tsistema\tfisico\tdiferencia\testado\n"


def ejecutar(*archivos):
    orden = ["java"]
    if agente := os.environ.get("CONCILIA_JACOCO"):
        orden.append(f"-javaagent:{agente}=destfile={RAIZ / 'build' / 'jacoco.exec'},append=true")
    orden.extend(["-jar", str(RAIZ / "build" / "concilia-stock.jar")])
    return subprocess.run(orden + list(map(str, archivos)), capture_output=True, timeout=35)


class ConciliacionCLI(unittest.TestCase):
    def setUp(self):
        temporal = tempfile.TemporaryDirectory()
        self.addCleanup(temporal.cleanup)
        self.directorio = Path(temporal.name)

    def comparar(self, sistema, fisico):
        archivos = []
        for nombre, datos in [("sistema.tsv", sistema), ("fisico.tsv", fisico)]:
            ruta = self.directorio / nombre
            ruta.write_bytes(datos.encode("utf-8") if isinstance(datos, str) else datos)
            archivos.append(ruta)
        return ejecutar(*archivos)

    def error_de_entrada(self, resultado, mensaje):
        self.assertEqual(resultado.returncode, 2, resultado.stderr)
        self.assertEqual(resultado.stdout, b"")
        self.assertIn(mensaje, resultado.stderr.decode("utf-8"))

    def test_cierre_completo(self):
        ruta = RAIZ / "ejemplos"
        r = ejecutar(ruta / "sistema.tsv", ruta / "fisico.tsv")
        self.assertEqual(r.returncode, 1)
        self.assertEqual(r.stdout, (ruta / "esperado.tsv").read_bytes())
        self.assertIn(b"Filas 6 | Con observaciones 4", r.stderr)

    def test_faltante_tiene_signo_negativo(self):
        r = self.comparar(CAB + "SUR\tCAF\t18\n", CAB + "SUR\tCAF\t15\n")
        self.assertEqual(r.returncode, 1)
        self.assertEqual(r.stdout.decode(), SALIDA + "SUR\tCAF\t18\t15\t-3\tFALTANTE\n")

    def test_sobrante_tiene_signo_positivo(self):
        r = self.comparar(CAB + "SUR\tCAF\t8\n", CAB + "SUR\tCAF\t10\n")
        self.assertEqual(r.returncode, 1)
        self.assertEqual(r.stdout.decode(), SALIDA + "SUR\tCAF\t8\t10\t2\tSOBRANTE\n")

    def test_cero_contado_es_una_medicion(self):
        r = self.comparar(CAB + "SUR\tCAF\t7\n", CAB + "SUR\tCAF\t0\n")
        self.assertEqual(r.returncode, 1)
        self.assertIn(b"7\t0\t-7\tFALTANTE", r.stdout)

    def test_sin_conteo_aunque_sistema_sea_cero(self):
        r = self.comparar(CAB + "SUR\tCAF\t0\n", CAB)
        self.assertEqual(r.returncode, 1)
        self.assertEqual(r.stdout.decode(), SALIDA + "SUR\tCAF\t0\t\t\tSIN_CONTEO\n")

    def test_no_registrado_aunque_conteo_sea_cero(self):
        r = self.comparar(CAB, CAB + "SUR\tCAF\t0\n")
        self.assertEqual(r.returncode, 1)
        self.assertEqual(r.stdout.decode(), SALIDA + "SUR\tCAF\t\t0\t\tNO_REGISTRADO\n")

    def test_sku_compartido_entre_sedes(self):
        datos = CAB + "SUR\tP1\t1\nNORTE\tP1\t9\n"
        r = self.comparar(datos, datos)
        self.assertEqual(r.returncode, 0)
        self.assertEqual(r.stdout.decode(), SALIDA + "NORTE\tP1\t9\t9\t0\tCOINCIDE\nSUR\tP1\t1\t1\t0\tCOINCIDE\n")

    def test_cierre_vacio_valido(self):
        r = self.comparar(CAB, CAB)
        self.assertEqual(r.returncode, 0)
        self.assertEqual(r.stdout.decode(), SALIDA)
        self.assertIn(b"Filas 0 | Con observaciones 0", r.stderr)

    def test_orden_de_entrada_indiferente(self):
        filas = ["SUR\tA\t0\n", "SUR\tB\t13\n", "NORTE\tA\t9\n"]
        uno = CAB + "".join(filas)
        dos = CAB + "".join(reversed(filas))
        a = self.comparar(uno, dos)
        b = self.comparar(dos, uno)
        self.assertEqual((a.returncode, b.returncode), (0, 0))
        self.assertEqual(a.stdout, b.stdout)

    def test_acepta_bom_crlf_y_ultima_fila_sin_salto(self):
        uno = "\ufeff" + CAB.replace("\n", "\r\n") + "LIMA\tA-1\t0"
        r = self.comparar(uno, CAB + "LIMA\tA-1\t0\n")
        self.assertEqual(r.returncode, 0)
        self.assertEqual(r.stdout.decode(), SALIDA + "LIMA\tA-1\t0\t0\t0\tCOINCIDE\n")

    def test_maximo_de_unidades_inclusivo(self):
        datos = CAB + "LIMA\tA1\t1000000\n"
        r = self.comparar(datos, datos)
        self.assertEqual(r.returncode, 0)
        self.assertIn(b"1000000\t1000000\t0\tCOINCIDE", r.stdout)

    def test_tope_de_unidades(self):
        self.error_de_entrada(self.comparar(CAB + "SUR\tA\t1000001\n", CAB), "Unidades supera")

    def test_unidades_negativas(self):
        self.error_de_entrada(self.comparar(CAB + "SUR\tA\t-3\n", CAB), "Fila 2")

    def test_unidades_decimales(self):
        self.error_de_entrada(self.comparar(CAB, CAB + "SUR\tA\t1.5\n"), "Físico | Fila 2")

    def test_unidades_vacias(self):
        self.error_de_entrada(self.comparar(CAB + "SUR\tA\t\n", CAB), "Unidades debe")

    def test_sede_y_sku_se_validan(self):
        for fila in ["sur\tA\t2\n", "SUR\tcódigo interno\t2\n"]:
            with self.subTest(fila=fila):
                r = self.comparar(CAB, CAB + fila)
                self.error_de_entrada(r, "Físico | Fila 2")
                self.assertNotIn(fila.encode().strip(), r.stderr)

    def test_columnas_adicionales(self):
        self.error_de_entrada(self.comparar(CAB + "SUR\tA\t1\textra\n", CAB), "tres campos")

    def test_fila_en_blanco(self):
        self.error_de_entrada(self.comparar(CAB + "\n", CAB), "Fila 2")

    def test_cabecera_erronea(self):
        self.error_de_entrada(self.comparar("sku\tsede\tunidades\n", CAB), "Sistema | Fila 1")

    def test_archivo_sin_cabecera(self):
        self.error_de_entrada(self.comparar("", CAB), "Sistema | Fila 1")

    def test_duplicado_en_sistema_incluso_con_cero(self):
        r = self.comparar(CAB + "SUR\tA\t0\nSUR\tA\t0\n", CAB)
        self.error_de_entrada(r, "Sistema | Fila 3")
        self.assertIn(b"duplicada", r.stderr)

    def test_duplicado_en_fisico_sin_informe_parcial(self):
        r = ejecutar(RAIZ / "ejemplos/sistema.tsv", RAIZ / "ejemplos/duplicado.tsv")
        self.error_de_entrada(r, "Físico | Fila 3")

    def test_utf8_invalido(self):
        self.error_de_entrada(self.comparar(CAB, CAB.encode() + bytes([255])), "UTF-8 válido")

    def test_archivo_demasiado_grande(self):
        r = self.comparar(CAB, b"x" * (2 * 1024 * 1024 + 1))
        self.error_de_entrada(r, "2 MiB")

    def test_maximo_de_filas_inclusivo(self):
        datos = CAB + "".join(f"LIMA\tP{i}\t0\n" for i in range(20_000))
        r = self.comparar(datos, datos)
        self.assertEqual(r.returncode, 0)
        self.assertEqual(len(r.stdout.splitlines()), 20_001)

    def test_exceso_de_filas(self):
        datos = CAB + "".join(f"LIMA\tP{i}\t0\n" for i in range(20_001))
        self.error_de_entrada(self.comparar(datos, CAB), "Fila 20002")

    def test_faltan_argumentos(self):
        self.error_de_entrada(ejecutar(), "Uso:")

    def test_archivo_inexistente(self):
        r = ejecutar(RAIZ / "ejemplos/sistema.tsv", self.directorio / "inexistente.tsv")
        self.error_de_entrada(r, "Físico | No se pudo")
