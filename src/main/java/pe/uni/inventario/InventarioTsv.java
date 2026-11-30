package pe.uni.inventario;

import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.InvalidPathException;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import java.util.regex.Pattern;

final class InventarioTsv {
    private static final int MAX_BYTES = 2 * 1024 * 1024;
    private static final int MAX_FILAS = 20_000;
    private static final int MAX_UNIDADES = 1_000_000;
    private static final String CABECERA = "sede\tsku\tunidades";
    private static final Pattern SEDE = Pattern.compile("[A-Z][A-Z0-9-]{0,15}");
    private static final Pattern SKU = Pattern.compile("[A-Z0-9][A-Z0-9-]{0,31}");
    private static final Pattern ENTERO = Pattern.compile("0|[1-9][0-9]{0,6}");

    private InventarioTsv() {}

    static Map<Articulo, Integer> leer(String archivo, String origen) throws IOException {
        byte[] bytes;
        try (InputStream entrada = Files.newInputStream(Path.of(archivo))) {
            bytes = entrada.readNBytes(MAX_BYTES + 1);
        } catch (IOException | InvalidPathException e) {
            throw new IOException(origen + " | No se pudo abrir o leer el archivo.", e);
        }
        if (bytes.length > MAX_BYTES) {
            throw new IOException(origen + " | El archivo supera 2 MiB.");
        }

        String texto;
        try {
            texto = StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(bytes)).toString();
        } catch (CharacterCodingException e) {
            throw new IOException(origen + " | Se requiere UTF-8 válido.", e);
        }
        if (texto.startsWith("\uFEFF")) {
            texto = texto.substring(1);
        }
        return registros(texto.lines().iterator(), origen);
    }

    private static Map<Articulo, Integer> registros(Iterator<String> lineas, String origen)
            throws IOException {
        if (!lineas.hasNext() || !CABECERA.equals(lineas.next())) {
            throw error(origen, 1, "Cabecera incorrecta. Se esperan sede, sku y unidades con tabuladores.");
        }

        Map<Articulo, Integer> registros = new HashMap<>();
        int fila = 1;
        while (lineas.hasNext()) {
            fila++;
            if (fila - 1 > MAX_FILAS) {
                throw error(origen, fila, "Se superaron 20000 filas de datos.");
            }
            String[] campos = lineas.next().split("\t", 4);
            if (campos.length != 3 || !SEDE.matcher(campos[0]).matches()
                    || !SKU.matcher(campos[1]).matches()) {
                throw error(origen, fila, "Se requieren tres campos y códigos válidos.");
            }
            if (!ENTERO.matcher(campos[2]).matches()) {
                throw error(origen, fila, "Unidades debe ser un entero entre 0 y 1000000.");
            }
            int unidades = Integer.parseInt(campos[2]);
            if (unidades > MAX_UNIDADES) {
                throw error(origen, fila, "Unidades supera 1000000.");
            }
            Articulo articulo = new Articulo(campos[0], campos[1]);
            if (registros.putIfAbsent(articulo, unidades) != null) {
                throw error(origen, fila, "La combinación de sede y SKU está duplicada.");
            }
        }
        return registros;
    }

    private static IOException error(String origen, int fila, String detalle) {
        return new IOException(origen + " | Fila " + fila + " | " + detalle);
    }
}
