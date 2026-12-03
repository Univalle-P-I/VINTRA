#!/bin/sh
# Inicializa el esquema de VINTRA la primera vez que arranca el contenedor.
#
# PostgreSQL ejecuta los archivos de /docker-entrypoint-initdb.d SOLO cuando el
# volumen de datos está vacío. Si la base ya existe, este script no se vuelve a
# ejecutar: para reconstruirla hay que borrar el volumen (docker compose down -v).
#
# Orden acordado en docs/base-de-datos/README.md (sección 3.2):
#   migraciones -> seeders -> triggers
# Dentro de cada carpeta, los archivos se aplican en orden numérico ascendente.
#
# El nombre empieza por 20_ para ejecutarse después de 10_postgis.sh, que trae
# la imagen postgis/postgis y deja la extensión disponible.

set -eu

SQL_DIR="${VINTRA_SQL_DIR:-/database}"

for carpeta in migrations seeders triggers; do
    echo "VINTRA: aplicando $carpeta"
    for archivo in $(find "$SQL_DIR/$carpeta" -maxdepth 1 -name '*.sql' | sort); do
        echo "  - $(basename "$archivo")"
        psql -v ON_ERROR_STOP=1 \
             --username "$POSTGRES_USER" \
             --dbname "$POSTGRES_DB" \
             --quiet \
             --file "$archivo"
    done
done

echo "VINTRA: esquema y datos iniciales listos"
