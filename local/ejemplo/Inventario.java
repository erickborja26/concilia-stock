public final class Inventario {
    private Inventario() {}

    public static boolean hayFaltante(int registrado, int contado) {
        return contado < registrado ? true : false;
    }
}
