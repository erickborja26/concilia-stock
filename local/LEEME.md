# Código Claro con SonarQube en tu equipo

Descomprime todo el ZIP y abre una terminal en la carpeta que contiene `README.md`, `docs` y `local`. En Windows puedes abrir PowerShell desde esa carpeta. Los comandos usan `python`. En Windows también puedes usar `py -3` y en macOS o Linux, `python3`. El asistente requiere Python 3.9 o posterior y utiliza únicamente su biblioteca estándar.

## Abrir Código Claro

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory docs
```

Abre http://127.0.0.1:8000. Los motores ya están compilados en el ZIP. Puedes analizar y descargar la propuesta sin instalar Node ni acceder a internet. Deja esta terminal abierta. Trabaja en una segunda terminal para usar SonarQube.

## Arrancar SonarQube Community Build

Instala Docker Desktop con contenedores Linux o Docker Engine con Compose v2. Ejecuta `docker compose version` y `docker info` para comprobar que el motor está activo. La primera ejecución necesita internet para descargar las imágenes. Asegura espacio y memoria para SonarQube, y que el puerto 9000 esté disponible. Consulta los [requisitos del host](https://docs.sonarsource.com/sonarqube-community-build/server-installation/pre-installation/linux) si Elasticsearch no inicia. En Windows con WSL2 estos límites corresponden al entorno Linux que ejecuta Docker.

```sh
python local/sonar.py iniciar
```

El asistente espera a que el servidor esté listo. Abre http://127.0.0.1:9000. En una instalación nueva, inicia sesión con `admin` / `admin` y establece una contraseña propia. Crea un proyecto local con la clave **codigo-claro-demo**. En **My Account → Security** genera un **User Token** con una cuenta que tenga **Browse** y **Execute Analysis** en ese proyecto. Copia su valor para el paso siguiente. La clave del proyecto y el token cumplen funciones diferentes.

## Analizar el ejemplo y tus fuentes

```sh
python local/sonar.py analizar
```

Pega el token cuando el asistente lo solicite. La entrada permanece oculta. El ejemplo contiene una función de inventario Java y una agenda Python. El scanner monta las fuentes en solo lectura. El informe identifica la tarea y el análisis terminado, guarda las condiciones del Quality Gate en `informes-sonar/<id>.json` y muestra el enlace al panel. Allí puedes revisar las incidencias y sus líneas. Un estado OK puede coexistir con incidencias abiertas.

Para tus fuentes, crea otro proyecto en el panel, usa su clave y pasa la ruta de su carpeta:

```sh
python local/sonar.py analizar "C:/mis proyectos/ventas" --clave ventas
```

En Linux o macOS usa una ruta de tu equipo, por ejemplo `"/home/usuario/proyectos/ventas"`. Usa la misma clave al comparar revisiones del mismo proyecto. Si el proyecto contiene varios archivos Java, compílalo primero con su proceso habitual y señala la carpeta de clases dentro del proyecto:

```sh
python local/sonar.py analizar "./ventas" --clave ventas --binarios-java target/classes
```

El asistente admite una carpeta de clases y un perfil genérico con exclusiones de dependencias y compilaciones. Para proyectos Java multimódulo o con dependencias y reportes específicos, usa el scanner de Maven o Gradle con la configuración propia del proyecto. El perfil incluido no importa cobertura de pruebas. Puedes comparar el original y la propuesta guardada por Código Claro ejecutando el scanner sobre ambas carpetas bajo la misma clave. Conserva cada informe y comprueba el contrato con las pruebas del proyecto.

## Detener y diagnosticar

```sh
python local/sonar.py registros
python local/sonar.py detener
```

El modo local conserva los proyectos y la configuración en volúmenes de Docker y publica el servicio en la interfaz de bucle local. Usa la base H2 integrada para evaluación en un equipo. Para automatización, el asistente admite la variable de entorno `SONAR_TOKEN`. Los códigos de salida son 0 cuando el Quality Gate devuelve OK, 1 para cualquier otro estado del gate y 2 cuando el análisis no se completa. Si recibes HTTP 401 o 403, revisa el tipo de token y los permisos de la cuenta. La aplicación web y el panel SonarQube realizan análisis independientes.
