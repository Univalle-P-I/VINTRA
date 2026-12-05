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
VINTRA_ENABLE_DEV_SEEDERS="${VINTRA_ENABLE_DEV_SEEDERS:-false}"

case "$VINTRA_ENABLE_DEV_SEEDERS" in
    true|false) ;;
    *)
        echo "VINTRA_ENABLE_DEV_SEEDERS debe ser true o false" >&2
        exit 1
        ;;
esac

es_seeder_de_desarrollo() {
    case "$(basename "$1")" in
        001_insert_user_account.sql|003_insert_profile.sql|010_insert_btura_neighborhood.sql|015_insert_crew.sql|016_insert_crew_member.sql|017_insert_driver.sql)
            return 0
            ;;
        *)
            return 1
            ;;
    esac
}

for carpeta in migrations seeders triggers; do
    echo "VINTRA: aplicando $carpeta"
    for archivo in $(find "$SQL_DIR/$carpeta" -maxdepth 1 -name '*.sql' | sort); do
        if [ "$carpeta" = "seeders" ] && es_seeder_de_desarrollo "$archivo" && [ "$VINTRA_ENABLE_DEV_SEEDERS" != "true" ]; then
            echo "  - omitido seeder de desarrollo: $(basename "$archivo")"
            continue
        fi

        echo "  - $(basename "$archivo")"
        psql -v ON_ERROR_STOP=1 \
             --username "$POSTGRES_USER" \
             --dbname "$POSTGRES_DB" \
             --quiet \
             --file "$archivo"
    done
done

echo "VINTRA: esquema y datos iniciales listos"
