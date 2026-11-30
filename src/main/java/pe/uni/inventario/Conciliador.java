package pe.uni.inventario;

import java.io.PrintWriter;
import java.util.Map;
import java.util.SortedSet;
import java.util.TreeSet;

final class Conciliador {
    private enum Estado { COINCIDE, FALTANTE, SOBRANTE, SIN_CONTEO, NO_REGISTRADO }

    record Resumen(int filas, int observaciones) {}

    private record Balance(Estado estado, Integer diferencia) {
        static Balance comparar(Integer sistema, Integer fisico) {
            if (fisico == null) {
                return new Balance(Estado.SIN_CONTEO, null);
            }
            if (sistema == null) {
                return new Balance(Estado.NO_REGISTRADO, null);
            }
            int diferencia = fisico - sistema;
            if (diferencia < 0) {
                return new Balance(Estado.FALTANTE, diferencia);
            }
            if (diferencia > 0) {
                return new Balance(Estado.SOBRANTE, diferencia);
            }
            return new Balance(Estado.COINCIDE, 0);
        }
    }

    private Conciliador() {}

    static Resumen escribir(Map<Articulo, Integer> sistema, Map<Articulo, Integer> fisico,
                            PrintWriter salida) {
        SortedSet<Articulo> articulos = new TreeSet<>(sistema.keySet());
        articulos.addAll(fisico.keySet());
        salida.print("sede\tsku\tsistema\tfisico\tdiferencia\testado\n");
        int observaciones = 0;
        for (Articulo articulo : articulos) {
            Integer registrado = sistema.get(articulo);
            Integer contado = fisico.get(articulo);
            Balance balance = Balance.comparar(registrado, contado);
            salida.print(String.join("\t", articulo.sede(), articulo.sku(), celda(registrado),
                    celda(contado), celda(balance.diferencia()), balance.estado().name()) + "\n");
            if (balance.estado() != Estado.COINCIDE) {
                observaciones++;
            }
        }
        return new Resumen(articulos.size(), observaciones);
    }

    private static String celda(Integer unidades) {
        return unidades == null ? "" : unidades.toString();
    }
}
