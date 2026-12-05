# Base de datos

Esta carpeta reúne los recursos de base de datos del proyecto, como migraciones, esquemas, disparadores y datos iniciales.

## Estado actual

- PostgreSQL se inicia desde `docker-compose.yml` en la raíz.
- La conexión de la API se configura en `backend/src/app.module.ts` y recibe sus valores mediante variables de entorno.
- El diseño y los acuerdos de datos están documentados en [`docs/base-de-datos/`](../docs/base-de-datos/README.md) y [`docs/DATABASE_DESIGN.md`](../docs/DATABASE_DESIGN.md).
- Las migraciones, los seeders, los esquemas y los disparadores se organizan en subcarpetas por tipo de recurso.

## Inicialización automática

La imagen de `database/Dockerfile` crea el esquema completo **la primera vez** que arranca el contenedor. El script [`init/20_vintra_schema.sh`](init/20_vintra_schema.sh) aplica los archivos en el orden acordado (**migraciones → seeders → triggers**), en orden numérico dentro de cada carpeta, y se detiene en el primer error.

Las cuentas y datos de prueba se omiten por defecto. Para crearlos en una base local desechable, establece `VINTRA_ENABLE_DEV_SEEDERS=true` en `.env` **antes del primer arranque**. La opción predeterminada de `.env.example` es `false`; no la habilites en staging ni producción. Los seeders no se vuelven a ejecutar sobre un volumen ya inicializado.

```bash
docker compose up -d --build database
docker compose logs database | grep VINTRA   # muestra cada archivo aplicado
```

La prueba automatizada de la imagen usa volúmenes Docker nuevos, comprueba que las migraciones y catálogos se carguen y verifica que las cuentas de desarrollo estén ausentes por defecto y aparezcan solo con la opción explícita. Se ejecuta con:

```bash
sh database/test/verify-init-image.sh
```

PostgreSQL solo ejecuta los scripts de inicialización cuando el volumen de datos está vacío. Si la base ya existía, los cambios en los `.sql` no se aplican solos; para reconstruirla desde cero (se pierden los datos locales):

```bash
docker compose down -v
docker compose up -d --build
```

## Usuarios de prueba

Cuando `VINTRA_ENABLE_DEV_SEEDERS=true`, los seeders crean una cuenta por rol para desarrollo. Todas usan la contraseña `Vintra-Dev-2026!`.

| Correo | Rol |
| --- | --- |
| `admin@vintra.test` | `ADMIN` |
| `operador@vintra.test` | `OP` |
| `conductor@vintra.test` | `DRIVER` |

No guardes credenciales reales ni archivos `.env` en el repositorio.
