package pe.uni.inventario;

record Articulo(String sede, String sku) implements Comparable<Articulo> {
    @Override
    public int compareTo(Articulo otro) {
        int porSede = sede.compareTo(otro.sede);
        return porSede == 0 ? sku.compareTo(otro.sku) : porSede;
    }
}
