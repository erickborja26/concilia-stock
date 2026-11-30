package pe.uni.inventario;

import java.io.IOException;
import java.io.PrintWriter;
import java.nio.charset.StandardCharsets;

public final class Aplicacion {
    private Aplicacion() {}

    public static void main(String[] args) {
        var salida = new PrintWriter(System.out, false, StandardCharsets.UTF_8);
        var avisos = new PrintWriter(System.err, true, StandardCharsets.UTF_8);
        System.exit(ejecutar(args, salida, avisos));
    }

    private static int ejecutar(String[] args, PrintWriter salida, PrintWriter avisos) {
        if (args.length != 2) {
            avisos.println("Uso: java -jar concilia-stock.jar sistema.tsv fisico.tsv");
            return 2;
        }
        try {
            var sistema = InventarioTsv.leer(args[0], "Sistema");
            var fisico = InventarioTsv.leer(args[1], "Físico");
            var resumen = Conciliador.escribir(sistema, fisico, salida);
            if (salida.checkError()) {
                avisos.println("No se pudo escribir el informe completo.");
                return 2;
            }
            avisos.println("Filas " + resumen.filas() + " | Con observaciones " + resumen.observaciones());
            return resumen.observaciones() == 0 ? 0 : 1;
        } catch (IOException e) {
            avisos.println(e.getMessage());
            return 2;
        }
    }
}
