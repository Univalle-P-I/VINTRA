# Infraestructura

Aquí se ubican los archivos que permiten ejecutar y desplegar los componentes de VINTRA.

## Archivos actuales

- [`../docker-compose.yml`](../docker-compose.yml): inicia PostgreSQL, la API y el frontend en conjunto desde la raíz.
- [`../Jenkinsfile`](../Jenkinsfile): pipeline de CI/CD de Jenkins; ver [JENKINS.md](../docs/infraestructura/JENKINS.md#pipeline-de-ci).
- [`jenkins/vintra-desplegar.sh`](jenkins/vintra-desplegar.sh): script de despliegue que se instala en la VPS como comando forzado de la clave de Jenkins; ver [Despliegue](../docs/infraestructura/JENKINS.md#despliegue).
- Los workflows de GitHub permanecen en [`../.github/workflows/`](../.github/workflows/), que es la ubicación que GitHub Actions requiere.
- La guía operativa y la documentación del VPS están en [`../docs/infraestructura/`](../docs/infraestructura/README.md).

## Ejecutar los servicios localmente

Desde la raíz del repositorio, crea `.env` a partir de `.env.example` y ejecuta:

```powershell
docker compose up --build
```

Para detenerlos:

```powershell
docker compose down
```

No guardes secretos del VPS ni credenciales reales en esta carpeta.
