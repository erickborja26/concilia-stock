// Los intervalos pertenecen siempre al texto original de Lezer.
function hijos(n) {
  const lista = [];
  for (let h = n.firstChild; h; h = h.nextSibling) lista.push(h);
  return lista;
}
const funciones = new Set([
  "FunctionDefinition",
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunction",
  "MethodDeclaration",
  "ConstructorDeclaration",
]);

function local(n, idioma) {
  if (n.name === "VariableDeclaration" && n.parent?.name === "Block") {
    return hijos(n).filter((h) => h.name === "VariableDefinition");
  }
  if (
    n.name === "VariableDeclarator" &&
    n.parent?.name === "LocalVariableDeclaration"
  ) {
    return [n.getChild("Definition")].filter(Boolean);
  }
  if (idioma === "python" && n.name === "AssignStatement") {
    const h = hijos(n);
    if (
      h.length === 3 &&
      h[0].name === "VariableName" &&
      h[1].name === "AssignOp"
    )
      return [h[0]];
  }
  return [];
}

export function inspeccionar(arbol, codigo, idioma) {
  const lista = [];
  const txt = (n) => codigo.slice(n.from, n.to);
  const registrar = (n, regla, tipo, mensaje, accion, cambio) =>
    lista.push({
      regla,
      tipo,
      mensaje,
      accion,
      desde: n.from,
      hasta: n.to,
      cambio,
    });
  const contextos = [];
  const ctx = () => contextos.at(-1);

  function simplificar(n) {
    const h = hijos(n);
    if (h.length !== 5) return;
    const py = idioma === "python";
    const [afirma, niega, condicion] = py
      ? [h[0], h[4], h[2]]
      : [h[2], h[4], h[0]];
    if (
      txt(afirma) !== (py ? "True" : "true") ||
      txt(niega) !== (py ? "False" : "false")
    )
      return;
    if (condicion.name !== "BinaryExpression") return;
    if (py && hijos(condicion).some((h) => h.name === "BinaryExpression"))
      return;
    const operadores = hijos(condicion).slice(1, -1).map(txt).join(" ");
    const booleanos = py
      ? ["is", "is not", "in", "not in"]
      : ["==", "!=", "===", "!==", ">", "<", ">=", "<=", "instanceof", "in"];
    if (!booleanos.includes(operadores)) return;
    registrar(
      n,
      "CAL-01",
      "Calidad",
      "El condicional repite el resultado de una comparación.",
      "Conservar la comparación, que ya produce un booleano.",
      "(" + txt(condicion) + ")",
    );
  }
  function claves(n) {
    const vistas = new Set();
    for (const propiedad of n.getChildren("Property")) {
      const clave = propiedad.getChild("PropertyName");
      if (!clave) continue;
      let valor;
      try {
        valor = JSON.parse(txt(clave));
      } catch {
        continue;
      }
      if (vistas.has(valor))
        registrar(
          clave,
          "ERR-02",
          "Error",
          "Clave JSON repetida en el mismo objeto.",
          "Elegir el valor correcto según el contrato de datos y conservar una sola clave.",
        );
      vistas.add(valor);
    }
  }
  function declaracionDescartable(id) {
    const esJava = idioma === "java";
    const declaracion = esJava ? id.parent?.parent : id.parent;
    if (declaracion?.nextSibling?.name !== "ReturnStatement") return;
    if (esJava) {
      const h = hijos(declaracion);
      const partes = hijos(id.parent);
      if (
        h.length !== 3 ||
        h[0].name !== "PrimitiveType" ||
        partes.length !== 3
      )
        return;
      const valor = txt(partes[2]);
      if (
        !(
          (txt(h[0]) === "boolean" && /^(true|false)$/.test(valor)) ||
          (txt(h[0]) === "int" &&
            /^\d{1,8}$/.test(valor) &&
            !/^0\d/.test(valor))
        )
      )
        return;
    } else {
      const h = hijos(declaracion).filter((n) => n.name !== ";");
      if (
        h.length !== 4 ||
        h[0].name !== "const" ||
        h[1].name !== "VariableDefinition" ||
        h[2].name !== "Equals" ||
        !["Number", "String", "BooleanLiteral", "null"].includes(h[3].name)
      )
        return;
    }
    // Solo retiramos una línea completa. Los comentarios y las expresiones con efectos quedan para revisión.
    const inicio = codigo.lastIndexOf("\n", declaracion.from - 1) + 1;
    const salto = codigo.indexOf("\n", declaracion.to);
    if (
      salto < 0 ||
      !/^[ \t]*$/.test(codigo.slice(inicio, declaracion.from)) ||
      !/^[ \t\r]*$/.test(codigo.slice(declaracion.to, salto))
    )
      return;
    return { desde: inicio, hasta: salto + 1 };
  }
  function revisar(n) {
    if (
      idioma === "python" &&
      n.name === "RaiseStatement" &&
      /^raise\s+NotImplementedError\s*\(\s*\)$/.test(txt(n))
    ) {
      registrar(
        n,
        "PY-IMPLEMENTAR",
        "Calidad",
        "La implementación sigue pendiente.",
        "Escribe el cuerpo según los requisitos y prueba el resultado.",
      );
    }
    if (n.type.isError) {
      registrar(
        n,
        "SIN-01",
        "Error",
        "La gramática encontró una expresión incompleta o inesperada.",
        "Revisar este punto y la línea anterior. Corregir la sintaxis y volver a analizar.",
      );
      return;
    }
    if (n.name === "ConditionalExpression" || n.name === "TernaryExpression")
      simplificar(n);
    if (idioma === "json" && n.name === "Object") claves(n);
    if (n.name === "BinaryExpression") {
      const h = hijos(n);
      if (
        idioma === "python" &&
        n.parent?.name === "AssignStatement" &&
        n.parent.lastChild?.from === n.from &&
        h.length === 3 &&
        txt(h[1]) === "+" &&
        [h[0], h[2]].every(
          (v) => v.name === "Number" && /^\d{1,100}$/.test(txt(v)),
        ) &&
        !txt(n).includes("#")
      ) {
        const suma = String(BigInt(txt(h[0])) + BigInt(txt(h[2])));
        registrar(
          n,
          "PY-SUMA",
          "Calidad",
          "La suma de dos enteros literales se puede calcular aquí.",
          "Sustituir la expresión por " + suma + ".",
          suma,
        );
      }
      if (
        h.length === 3 &&
        ["/", "//", "%"].includes(txt(h[1])) &&
        /^(?:0|0n)$/.test(txt(h[2])) &&
        ["Number", "IntegerLiteral", "FloatingPointLiteral"].includes(h[0].name)
      ) {
        registrar(
          n,
          "ERR-01",
          "Error",
          "Operación numérica con divisor literal cero.",
          "Definir el resultado esperado para cero y cubrirlo con una prueba de límite.",
        );
      }
      if (
        h.length === 3 &&
        ["==", "!="].includes(txt(h[1])) &&
        !["python", "java"].includes(idioma)
      ) {
        registrar(
          h[1],
          "CAL-03",
          "Calidad",
          "La igualdad permite conversión implícita de tipos.",
          "Comprobar los tipos esperados antes de elegir una comparación estricta.",
        );
      }
    }
    if (n.name === "CallExpression" && n.firstChild?.name === "VariableName") {
      const nombre = txt(n.firstChild);
      if (nombre === "eval" || (idioma === "python" && nombre === "exec")) {
        registrar(
          n.firstChild,
          "SEG-01",
          "Seguridad",
          "Llamada a " + nombre + " que puede interpretar texto como código.",
          "Verificar el origen del argumento y sustituir la evaluación por un parser de datos o una lista de operaciones admitidas.",
        );
      }
    }
    if (
      n.name === "AssignmentExpression" &&
      n.firstChild?.name === "MemberExpression"
    ) {
      const destino = n.firstChild;
      if (
        destino.lastChild?.name === "PropertyName" &&
        txt(destino.lastChild) === "innerHTML"
      ) {
        registrar(
          destino,
          "SEG-02",
          "Seguridad",
          "La asignación interpreta contenido como HTML.",
          "Usar textContent para texto o verificar la política de saneamiento si se requiere marcado.",
        );
      }
    }
    if (
      n.name === "MethodInvocation" &&
      /^Runtime\s*\.\s*getRuntime\s*\(\s*\)\s*\.\s*exec$/.test(
        codigo.slice(n.from, n.getChild("ArgumentList")?.from).trim(),
      )
    ) {
      registrar(
        n,
        "SEG-03",
        "Seguridad",
        "El método solicita la ejecución de un proceso externo.",
        "Revisar el origen de los argumentos y limitar los programas permitidos.",
      );
    }
    if (n.name === "ParamList" && idioma === "python") {
      for (const h of hijos(n)) {
        if (
          ["ArrayExpression", "DictionaryExpression", "SetExpression"].includes(
            h.name,
          ) &&
          h.prevSibling?.name === "AssignOp"
        ) {
          registrar(
            h,
            "ERR-03",
            "Error",
            "El valor mutable predeterminado se comparte entre llamadas.",
            "Si se espera un objeto nuevo, crearlo dentro de la función y probar dos llamadas consecutivas.",
          );
        }
      }
    }
    if (n.name === "CatchClause") {
      const bloque = n.getChild("Block");
      if (
        bloque &&
        hijos(bloque).every(
          (h) => ["{", "}"].includes(h.name) || h.name.includes("Comment"),
        )
      ) {
        registrar(
          bloque,
          "CAL-04",
          "Calidad",
          "El bloque de captura descarta la excepción.",
          "Documentar la recuperación esperada o propagar el error y probar esa ruta.",
        );
      }
    }
    if (n.name === "except" && n.nextSibling?.name === "Body") {
      registrar(
        n,
        "CAL-04",
        "Calidad",
        "La captura sin tipo intercepta todas las excepciones.",
        "Identificar la excepción esperada y definir cómo recuperarse de ella.",
      );
    }
    if (ctx()) {
      if (n.name === "with" || (n.name === "VariableName" && txt(n) === "eval"))
        ctx().dinamico = true;
      for (const id of local(n, idioma)) ctx().locales.push(id);
      if (
        [
          "VariableName",
          "VariableDefinition",
          "Identifier",
          "Definition",
          "PropertyDefinition",
          "PropertyName",
          "JSXIdentifier",
          "TypeName",
        ].includes(n.name)
      ) {
        ctx().nombres.set(txt(n), (ctx().nombres.get(txt(n)) || 0) + 1);
      }
      if (n.name === "ReturnStatement" && n.parent?.name === "Block") {
        const anterior = n.prevSibling;
        const id = n.firstChild?.nextSibling;
        if (
          id &&
          anterior &&
          ["VariableDeclaration", "LocalVariableDeclaration"].includes(
            anterior.name,
          )
        ) {
          const ids = local(anterior, idioma);
          const declarador = anterior.getChild("VariableDeclarator");
          const javaSimple =
            declarador &&
            anterior.getChildren("VariableDeclarator").length === 1 &&
            hijos(declarador).length === 1;
          const jsSimple =
            ids.length === 1 &&
            hijos(anterior).every((h) =>
              ["var", "let", "VariableDefinition", ";"].includes(h.name),
            );
          const nombre = javaSimple
            ? declarador.getChild("Definition")
            : jsSimple
              ? ids[0]
              : null;
          if (
            nombre &&
            txt(nombre) === txt(id) &&
            (javaSimple || anterior.firstChild?.name === "let")
          ) {
            registrar(
              id,
              "ERR-04",
              "Error",
              "Se devuelve una variable local inmediatamente después de declararla sin valor.",
              "Asignar un valor que cumpla el contrato y probar el resultado antes de devolverlo.",
            );
          }
        }
      }
    }
  }
  arbol.iterate({
    enter(ref) {
      const n = ref.node;
      if (funciones.has(n.name))
        contextos.push({ locales: [], nombres: new Map() });
      revisar(n);
    },
    leave(ref) {
      if (!funciones.has(ref.name)) return;
      const actual = contextos.pop();
      for (const id of actual.locales) {
        const nombre = txt(id);
        if (!nombre.startsWith("_") && actual.nombres.get(nombre) === 1) {
          const edicion =
            idioma === "python" || actual.dinamico || codigo.includes("\\u")
              ? undefined
              : declaracionDescartable(id);
          registrar(
            id,
            "CAL-02",
            "Calidad",
            "Variable local «" + nombre + "» sin otra referencia visible.",
            edicion
              ? "Retirar la declaración local con inicializador literal."
              : "Revisar accesos dinámicos y efectos del inicializador antes de eliminar la declaración.",
            edicion ? "" : undefined,
          );
          if (edicion) lista.at(-1).edicion = edicion;
        }
      }
      // Una función interna puede cerrar sobre los nombres de la función externa.
      if (ctx()) {
        if (actual.dinamico) ctx().dinamico = true;
        for (const [k, v] of actual.nombres)
          ctx().nombres.set(k, (ctx().nombres.get(k) || 0) + v);
      }
    },
  });
  return lista;
}
