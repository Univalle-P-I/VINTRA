FROM postgis/postgis:16-3.6

# Scripts SQL del proyecto. No se ejecutan por estar aquí: los aplica el
# script de inicialización en el orden migraciones -> seeders -> triggers.
COPY migrations/ /database/migrations/
COPY seeders/ /database/seeders/
COPY triggers/ /database/triggers/

# Todo lo que está en /docker-entrypoint-initdb.d se ejecuta una sola vez,
# cuando el volumen de datos está vacío (primer arranque).
COPY --chmod=755 init/20_vintra_schema.sh /docker-entrypoint-initdb.d/20_vintra_schema.sh

EXPOSE 5432
