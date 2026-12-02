# Configuración del VPS de VINTRA

Esta guía describe la infraestructura y el despliegue de VINTRA en el VPS. Distingue la configuración confirmada de los aspectos que todavía requieren verificación.

## Infraestructura + Entorno Jenkins

- **Servidor elegido:** VPS `srv2063683`
- **Proveedor:** Hostinger.
- **Recursos:** 
    - **CPU:** 1 vCPU.
    - **RAM:** 3.8GB Total.
    - **DISCO:** 48GB disco libre.
    - **Uso Docker actual:** 7 imagenes.
- **Acceso Jenkins:**
    - **URL/IP/Puerto Jenkins:** `https://cintra.qsuene.com`, IP `127.0.0.1`, Puerto `8080`. 
- **Sistema operativo:** Ubuntu 26.04.1 LTS.
- **Proxy web y terminación HTTPS:** Apache.
- **Certificados TLS:** Certbot.
- **Contenedores:** Docker Compose.
- **Persistencia:** /var/jenkins_home.
- **Despliegue automático:** Jenkins mediante SSH.
- **Acceso administrativo:** `root`, `jenkins_ci` `vintra_deploy`.
- **Responsable operativo:** Daniel Enrique Renteria Hurtado (perteneciente a la célula de github).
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

Los workflows [`production-deploy.yml`](../../.github/workflows/production-deploy.yml) y [`staging-deploy.yml`](../../.github/workflows/staging-deploy.yml) ejecutan el despliegue por SSH cuando hay un push a `main` y `develop`, respectivamente. Ambos despliegan en el mismo VPS, pero usan directorios y proyectos Compose separados. El despliegue se encuentra en funcionamiento.

Los workflows requieren los secretos de GitHub `HOST`, `USERNAME` y `SSH_KEY`. Configúrados en la sección de secretos del repositorio.

Cada directorio de despliegue tiene su propio archivo `.env`, con valores distintos donde corresponda. En particular, configurados con la IP `127.0.0.1` y los puertos de cada entorno indicados abajo. Las variables `VITE_API_URL` y `VITE_BASE_PATH` se incorporan durante la compilación del frontend; el valor local de `.env.example` no debe copiarse sin revisar en el VPS.

## Puertos y exposición de red

Los puertos publicados por Docker escuchan únicamente en `127.0.0.1`; no son accesibles directamente desde Internet. Apache debe ser el punto de entrada público y dirigir las solicitudes a los servicios locales.

| Entorno | Frontend | API | PostgreSQL |
| --- | ---: | ---: | ---: |
| Producción | `127.0.0.1:5174` | `127.0.0.1:3004` | `127.0.0.1:5432` |
| Staging | `127.0.0.1:5175` | `127.0.0.1:3003` | `127.0.0.1:5434` |

Los puertos son los valores comprobados en el VPS mediante `sudo ss -ltnp` el 30 de noviembre de 2026. Cada puerto Docker escucha únicamente en loopback:

- Puerto 5174: frontend de producción.
- Puerto 5175: frontend de staging.
- Puerto 3004: API de producción.
- Puerto 3003: API de staging.
- Puerto 5432: PostgreSQL de producción.
- Puerto 5434: PostgreSQL de staging.

El puerto interno de PostgreSQL entre contenedores sigue siendo `5432`; la columna muestra el puerto publicado en el host.

### Reglas de UFW

UFW está activo. Según la salida de `sudo ufw status` consultada el 30 de noviembre de 2026, estas reglas permiten conexiones desde cualquier origen tanto por IPv4 como por IPv6:

| Puerto | Protocolo | Servicio esperado | IPv4 | IPv6 |
| --- | --- | --- | --- | --- |
| `22` | TCP | SSH | Permitido desde cualquier origen | Permitido desde cualquier origen |
| `80` | TCP | HTTP / Apache | Permitido desde cualquier origen | Permitido desde cualquier origen |
| `443` | TCP | HTTPS / Apache | Permitido desde cualquier origen | Permitido desde cualquier origen |
| `8080` | TCP | HTTPS / APACHE | Permitido desde cualquier origen| Permitido desde cualquier origen|

Los puertos `3003`, `3004`, `5174`, `5175`, `5432` y `5434` no aparecen entre las reglas permitidas de UFW. La captura de `ss -ltnp` muestra esos servicios Docker escuchando en `127.0.0.1`, por lo que no deben quedar expuestos directamente a Internet. Solo deben abrirse los puertos públicos necesarios: SSH 22, HTTP 80 y HTTPS 443.

## Variables de entorno

El `docker-compose.yml` de la raíz necesita credenciales de PostgreSQL y `JWT_SECRET`, además de los puertos y las variables de frontend que deben ajustarse por entorno. Cada archivo `.env` del VPS debe incluir, como mínimo:

- `POSTGRES_DB`, `POSTGRES_USER` y `POSTGRES_PASSWORD`.
- `JWT_SECRET`, generado como un valor aleatorio y mantenido en privado.
- `IP`, `POSTGRES_PORT`, `BACKEND_PORT` y `FRONTEND_PORT`, con `IP=127.0.0.1`.
- `CORS_ORIGIN`, correspondiente al origen público del frontend.
- `VITE_API_URL`, la URL pública correcta de la API una vez confirmada.
- `VITE_BASE_PATH`, cuando se requiera para servir el frontend bajo una ruta como `/dev`.

No se deben de usar las credenciales de ejemplo como credenciales reales. El archivo `.env.example` solo funciona para desarrollo local.

## Respaldos

La configuración de respaldos de PostgreSQL sigue en proceso. La frecuencia mencionada previamente —cada dos días a las 3:00 a. m.— no está confirmada como una tarea operativa. Aún se deben documentar el destino, la retención y el procedimiento, y probar una restauración.

## Pendientes de verificación

- Completar y probar respaldos y restauración de PostgreSQL.
