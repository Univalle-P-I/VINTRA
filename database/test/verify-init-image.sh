#!/bin/sh
set -eu

REPOSITORY_ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)"
RUN_ID="${GITHUB_RUN_ID:-local}-$$"
IMAGE="vintra-database-init-test:$RUN_ID"
CONTAINER_PREFIX="vintra-init-test-$RUN_ID"
DATABASE="vintra_test"
DATABASE_USER="vintra_test"
DATABASE_PASSWORD="vintra_test_password"
CONTAINERS=""
VOLUMES=""

cleanup() {
    for container in $CONTAINERS; do
        docker rm --force "$container" >/dev/null 2>&1 || true
    done
    for volume in $VOLUMES; do
        docker volume rm "$volume" >/dev/null 2>&1 || true
    done
    docker image rm "$IMAGE" >/dev/null 2>&1 || true
}
trap cleanup EXIT HUP INT TERM

docker build \
    --tag "$IMAGE" \
    --file "$REPOSITORY_ROOT/database/Dockerfile" \
    "$REPOSITORY_ROOT/database"

query() {
    docker exec "$1" psql \
        --username "$DATABASE_USER" \
        --dbname "$DATABASE" \
        --no-align \
        --tuples-only \
        --command "$2"
}

verify_case() {
    mode="$1"
    expected_users="$2"
    expected_neighborhoods="$3"
    name="$CONTAINER_PREFIX-$mode"
    volume="$name-data"
    CONTAINERS="$CONTAINERS $name"
    VOLUMES="$VOLUMES $volume"

    docker volume create "$volume" >/dev/null

    if [ "$mode" = "default" ]; then
        docker run --detach \
            --name "$name" \
            --env "POSTGRES_DB=$DATABASE" \
            --env "POSTGRES_USER=$DATABASE_USER" \
            --env "POSTGRES_PASSWORD=$DATABASE_PASSWORD" \
            --volume "$volume:/var/lib/postgresql/data" \
            "$IMAGE" >/dev/null
    else
        docker run --detach \
            --name "$name" \
            --env "POSTGRES_DB=$DATABASE" \
            --env "POSTGRES_USER=$DATABASE_USER" \
            --env "POSTGRES_PASSWORD=$DATABASE_PASSWORD" \
            --env VINTRA_ENABLE_DEV_SEEDERS=true \
            --volume "$volume:/var/lib/postgresql/data" \
            "$IMAGE" >/dev/null
    fi

    attempts=0
    while [ "$attempts" -lt 60 ]; do
        if docker logs "$name" 2>&1 | grep -Fq 'VINTRA: esquema y datos iniciales listos'; then
            break
        fi

        if [ "$(docker inspect --format '{{.State.Running}}' "$name")" != "true" ]; then
            docker logs "$name"
            echo "ERROR: el contenedor terminó antes de inicializar la base ($mode)." >&2
            return 1
        fi

        attempts=$((attempts + 1))
        sleep 2
    done

    if [ "$attempts" -ge 60 ]; then
        docker logs "$name"
        echo "ERROR: expiró la espera de inicialización ($mode)." >&2
        return 1
    fi

    attempts=0
    while [ "$attempts" -lt 60 ]; do
        if docker exec "$name" pg_isready --username "$DATABASE_USER" --dbname "$DATABASE"; then
            break
        fi

        if [ "$(docker inspect --format '{{.State.Running}}' "$name")" != "true" ]; then
            docker logs "$name"
            echo "ERROR: el contenedor dejó de ejecutarse antes de aceptar conexiones ($mode)." >&2
            return 1
        fi

        attempts=$((attempts + 1))
        sleep 2
    done

    if [ "$attempts" -ge 60 ]; then
        docker logs "$name"
        echo "ERROR: PostgreSQL no aceptó conexiones a tiempo ($mode)." >&2
        return 1
    fi

    required_tables="$(query "$name" "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('user_account', 'profile', 'driver', 'vehicle', 'vehicle_type', 'assignment', 'microroute_schedule')")"
    if [ "$required_tables" -ne 7 ]; then
        echo "ERROR: faltan tablas requeridas después de las migraciones ($mode)." >&2
        return 1
    fi

    catalog_count="$(query "$name" "SELECT COUNT(*) FROM vehicle_type")"
    if [ "$catalog_count" -lt 1 ]; then
        echo "ERROR: no se cargó el catálogo de tipos de vehículo ($mode)." >&2
        return 1
    fi

    test_account_count="$(query "$name" "SELECT COUNT(*) FROM user_account WHERE email IN ('admin@vintra.test', 'operador@vintra.test', 'conductor@vintra.test')")"
    if [ "$test_account_count" -ne "$expected_users" ]; then
        echo "ERROR: se esperaban $expected_users cuentas de prueba y se encontraron $test_account_count ($mode)." >&2
        return 1
    fi

    profile_count="$(query "$name" "SELECT COUNT(*) FROM profile WHERE user_role IN ('ADMIN', 'OP', 'DRIVER')")"
    expected_profiles="$expected_users"
    if [ "$profile_count" -ne "$expected_profiles" ]; then
        echo "ERROR: se esperaban $expected_profiles perfiles de prueba y se encontraron $profile_count ($mode)." >&2
        return 1
    fi

    demo_neighborhood_count="$(query "$name" "SELECT COUNT(*) FROM btura_neighborhood WHERE name IN ('Barrio Demo Norte', 'Barrio Demo Centro', 'Barrio Demo Sur')")"
    if [ "$demo_neighborhood_count" -ne "$expected_neighborhoods" ]; then
        echo "ERROR: se esperaban $expected_neighborhoods barrios demo y se encontraron $demo_neighborhood_count ($mode)." >&2
        return 1
    fi

    echo "PASS: esquema, migraciones y catálogo inicializados; cuentas de prueba=$test_account_count, barrios demo=$demo_neighborhood_count ($mode)."
}

verify_case default 0 0
verify_case enabled 3 3
