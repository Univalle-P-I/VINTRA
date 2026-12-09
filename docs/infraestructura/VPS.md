# Configuración del VPS de VINTRA

Esta guía describe la infraestructura y el despliegue de VINTRA en el VPS. Distingue la configuración confirmada de los aspectos que todavía requieren verificación.

## Infraestructura + Entorno Jenkins

- **Servidor elegido:** VPS `srv2063683` (acordado para alojamiento de Jenkins).
- **Proveedor:** Hostinger.
- **Costos:** No aplica.
- **Recursos:**
  - **CPU:** 1 vCPU.
  - **RAM:** 3.8GB Total.
  - **DISCO:** 48GB disco libre.
  - **Uso Docker actual:** 7 imagenes.
- **Acceso Jenkins:**
  - **URL pública:** `https://cintra.qsuene.com`.
  - **Proxy inverso y TLS:** Apache termina HTTPS en el puerto `443` (con certificados gestionados por Certbot) y reenvía el tráfico internamente a Jenkins en `127.0.0.1:8080`.
- **Sistema operativo:** Ubuntu 26.04.1 LTS.
- **Proxy web y terminación HTTPS:** Apache.
- **Certificados TLS:** Certbot.
- **Contenedores:** Docker Compose.
- **Persistencia:** `/var/jenkins_home` (confirmada como ubicación persistente acordada para configuración y jobs de Jenkins).
- **Despliegue vigente:** Jenkins despliega `develop` y `main` por SSH después de validar cada commit ([JENKINS.md](JENKINS.md#despliegue)). Los workflows de GitHub Actions quedan solo como respaldo manual.
- **Accesos administrativo y cuentas:**
  - **Acceso administrativo:**
    - `root`: Administración general del VPS y servicios del sistema (`ufw`, `apache2`, `docker`, gestión de usuarios y sistema). Personas autorizadas: Daniel Enrique Renteria Hurtado. Método: acceso SSH por clave autorizada.
    - `jenkins_ci`: Ejecución de jobs de CI/CD de Jenkins. Operaciones previstas por convenio: descargar/actualizar código en el workspace de build, compilar y construir imágenes Docker de VINTRA, ejecutar validaciones/pruebas de CI y disparar el despliegue hacia `vintra_deploy` vía SSH. Pertenece al grupo `docker` y no administra `ufw` ni Apache; el alcance a VINTRA se aplica por convención en los pipelines (no mediante restricción técnica del grupo `docker`).
    - `vintra_deploy`: Despliegue de los entornos de VINTRA en el VPS. Operaciones previstas por convenio: actualizar los archivos/proyectos de despliegue de VINTRA, ejecutar `docker compose` (`up -d`, `pull`/`build`, `restart`, `ps`/`logs`) sobre los proyectos de VINTRA y comprobar su estado. Actualmente pertenece al grupo `docker`; esto concede control efectivo sobre el daemon y debe considerarse equivalente a privilegios elevados, aunque no se haya delegado el uso de la credencial. Por eso Jenkins no recibe una sesión de esta cuenta: su clave está autorizada con `restrict`, `from="172.17.0.0/16"` y el comando forzado `/usr/local/bin/vintra-desplegar`, que solo permite desplegar o consultar `staging` y `produccion` ([JENKINS.md](JENKINS.md#despliegue)). Es dueña de las dos carpetas de despliegue. La pertenencia al grupo no reemplaza controles técnicos: tampoco modifica reglas de firewall ni configuración global de Apache por sí sola.
  - **Autorización y control de acceso:** Solo el personal/responsables autorizados del proyecto tienen acceso administrativo; el acceso SSH se gestiona mediante llaves autorizadas y el acceso administrativo se restringe a personas autorizadas (sin credenciales ni secretos en el repositorio).
- **Responsable operativo:** Daniel Enrique Renteria Hurtado
- **Coautores:** Célula de github.

## Entornos y URLs

Producción y staging se ejecutan en el mismo subdominio, en rutas distintas:

| Entorno | Rama | URL del frontend | Directorio en el VPS | Proyecto Compose |
| --- | --- | --- | --- | --- |
| Producción | `main` | `https://vintra.qsuene.com` | `/var/www/vintra.qsuene.com/html-main/VINTRA` | `vintra-main` |
| Staging | `develop` | `https://vintra.qsuene.com/dev` | `/var/www/vintra.qsuene.com/html-dev/VINTRA` | `vintra-dev` |

La URL pública de la API para cada entorno se establece por HTTPS:

| Entorno | VITE_API_URL | CORS_ORIGIN |
| --- | --- | --- |
| Producción | `https://vintra.qsuene.com/api` | `https://vintra.qsuene.com` |
| Staging | `https://vintra.qsuene.com/dev/api` | `https://vintra.qsuene.com` |

Apache recibe las solicitudes públicas por los puertos 80 y 443 y las dirige a los contenedores publicados en `127.0.0.1`. El cliente también debe usar HTTPS para evitar mezclar configuración segura e insegura.

## Despliegue

Jenkins despliega por SSH cuando un build de `develop` o `main` pasa todas sus etapas: `develop` va a staging y `main` a producción, en el mismo VPS pero con directorios y proyectos Compose separados. El procedimiento, la preparación de la VPS y la forma de volver a una versión anterior están en [JENKINS.md](JENKINS.md#despliegue).

Los workflows [`production-deploy.yml`](../../.github/workflows/production-deploy.yml) y [`staging-deploy.yml`](../../.github/workflows/staging-deploy.yml) ya no se ejecutan con cada push. Quedan como respaldo manual (**Actions → Run workflow**) por si Jenkins no está disponible, y despliegan la punta de la rama sin validarla. Requieren los secretos de GitHub `HOST`, `USERNAME` y `SSH_KEY`, configurados en la sección de secretos del repositorio.

Cada directorio de despliegue tiene su propio archivo `.env`, con valores distintos donde corresponda. En particular, configurados con la IP `127.0.0.1` y los puertos de cada entorno indicados abajo. Docker Compose lee ese `.env` al ejecutar `up --build`; `VITE_API_URL` se incorpora durante la compilación del frontend. Debe coincidir con la URL pública de la tabla anterior: producción usa `https://vintra.qsuene.com/api` y staging usa `https://vintra.qsuene.com/dev/api`. Compose exige que la variable esté definida y falla el build si falta, en lugar de generar una imagen apuntando accidentalmente a `localhost`. El valor local de `.env.example` no debe copiarse sin revisar en el VPS.

## Puertos y exposición de red

Los puertos publicados por Docker escuchan únicamente en `127.0.0.1`; no son accesibles directamente desde Internet. Apache debe ser el punto de entrada público y dirigir las solicitudes a los servicios locales.

| Entorno | Frontend | API | PostgreSQL |
| --- | ---: | ---: | ---: |
| Producción | `127.0.0.1:5174` | `127.0.0.1:3003` | `127.0.0.1:5432` |
| Staging | `127.0.0.1:5175` | `127.0.0.1:3004` | `127.0.0.1:5434` |

Los puertos son los valores comprobados en el VPS mediante `sudo ss -ltnp` el 30 de noviembre de 2026. Cada puerto Docker escucha únicamente en loopback:

- Puerto 5174: frontend de producción.
- Puerto 5175: frontend de staging.
- Puerto 3003: API de producción.
- Puerto 3004: API de staging.
- Puerto 5432: PostgreSQL de producción.
- Puerto 5434: PostgreSQL de staging.

El puerto interno de PostgreSQL entre contenedores sigue siendo `5432`; la columna muestra el puerto publicado en el host.

### Reglas de UFW

UFW está activo. Según la salida de `sudo ufw status` consultada el 30 de noviembre de 2026, estas reglas permiten conexiones tanto por IPv4 como por IPv6:

| Puerto | Protocolo | Servicio esperado | IPv4 | IPv6 |
| --- | --- | --- | --- | --- |
| `22` | TCP | SSH | Permitido | Permitido |
| `80` | TCP | HTTP / Apache | Permitido | Permitido |
| `443` | TCP | HTTPS / Apache | Permitido | Permitido |

- El puerto `8080` de Jenkins permanece en `127.0.0.1` detrás de Apache y no se expone públicamente en UFW. Los puertos `3003`, `3004`, `5174`, `5175`, `5432`, `5434` y `8080` no aparecen entre las reglas permitidas de UFW. La captura de `ss -ltnp` muestra esos servicios Docker escuchando en `127.0.0.1`, por lo que no deben quedar expuestos directamente a Internet. Solo deben abrirse los puertos públicos necesarios: SSH 22, HTTP 80 y HTTPS 443.

## Variables de entorno

El `docker-compose.yml` de la raíz necesita credenciales de PostgreSQL y `JWT_SECRET`, además de los puertos y las variables de frontend que deben ajustarse por entorno. Cada archivo `.env` del VPS debe incluir, como mínimo:

- `POSTGRES_DB`, `POSTGRES_USER` y `POSTGRES_PASSWORD`.
- `JWT_SECRET`, generado como un valor aleatorio y mantenido en privado.
- `IP`, `POSTGRES_PORT`, `BACKEND_PORT` y `FRONTEND_PORT`, con `IP=127.0.0.1`.
- `CORS_ORIGIN`, correspondiente al origen público del frontend.
- `VITE_API_URL`, `https://vintra.qsuene.com/api` en producción o `https://vintra.qsuene.com/dev/api` en staging.
- `VITE_BASE_PATH`, cuando se requiera para servir el frontend bajo una ruta como `/dev`.

No se deben de usar las credenciales de ejemplo como credenciales reales. El archivo `.env.example` solo funciona para desarrollo local.

## Respaldos

La configuración de respaldos de PostgreSQL sigue en proceso. La frecuencia mencionada previamente —cada dos días a las 3:00 a. m.— no está confirmada como una tarea operativa. Aún se deben documentar el destino, la retención y el procedimiento, y probar una restauración.

## Pendientes de verificación

- Completar y probar respaldos y restauración de PostgreSQL.

## Jenkins

El registro de acceso, configuración, cuentas y plugins de Jenkins está en [JENKINS.md](JENKINS.md).
