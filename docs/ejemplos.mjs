export const ejemplos = [
  {
    ruta: "calificaciones.js",
    codigo: `export function aprueba(nota) {
  const curso = "Álgebra";
  return nota >= 11 ? true : false;
}

export function coincide(nota, referencia) {
  return nota == referencia;
}
`,
  },
  {
    ruta: "agenda.py",
    codigo: `def sin_reserva(fecha):
    return True if fecha is None else False

def registrar(nombre, invitados=[]):
    invitados.append(nombre)
    return invitados
`,
  },
  {
    ruta: "Tarifa.java",
    codigo: `class Tarifa {
    static boolean aplicaDescuento(int edad) {
        int temporal = 5;
        return edad >= 65 ? true : false;
    }
}
`,
  },
  {
    ruta: "preferencias.json",
    codigo: `{"tema":"claro","idioma":"es","tema":"oscuro"}
`,
  },
  {
    ruta: "Inventario.java",
    codigo: `class Inventario {
    static boolean hayFaltante(int registrado, int contado) {
        int temporal = 5;
        return contado < registrado ? true : false;
    }
}
`,
  },
  {
    ruta: "informe.py",
    codigo: `def saludo():
    print(f"listo");
    return sin_definir
`,
  },
];
