#!/usr/bin/env bash
# Despliegue de VINTRA en la VPS, invocado por Jenkins por SSH.
#
# Se instala como /usr/local/bin/vintra-desplegar (dueño root, modo 0755) y se
# fija como comando forzado de la clave de Jenkins en
# ~vintra_deploy/.ssh/authorized_keys. Así esa clave solo puede ejecutar este
# script, sea cual sea el comando que pida el cliente. El texto que envía
# Jenkins llega en SSH_ORIGINAL_COMMAND y se valida aquí:
#
#   desplegar <staging|produccion> <sha de 40 caracteres>
#   estado    <staging|produccion>
#
# Cada entorno tiene fija su carpeta, su rama y su proyecto de Docker Compose,
# así que el cliente no puede elegir rutas ni comandos. Solo se despliega el
# commit que sea, en ese momento, la punta de la rama del entorno en GitHub.
# Ver docs/infraestructura/JENKINS.md, sección "Despliegue".

set -euo pipefail

falla() {
  echo "vintra-desplegar: $*" >&2
  exit 2
}

read -r -a partes <<< "${SSH_ORIGINAL_COMMAND:-}"
accion="${partes[0]:-}"
entorno="${partes[1]:-}"
commit="${partes[2]:-}"

case "$entorno" in
  staging)
    carpeta=/var/www/vintra.qsuene.com/html-dev/VINTRA
    rama=develop
    proyecto=vintra-dev
    ;;
  produccion)
    carpeta=/var/www/vintra.qsuene.com/html-main/VINTRA
    rama=main
    proyecto=vintra-main
    ;;
  *)
    falla "entorno no permitido: '${entorno}'. Uso: desplegar <staging|produccion> <sha> | estado <staging|produccion>"
    ;;
esac

[ -d "$carpeta/.git" ] || falla "$carpeta no es un repositorio git."
[ -f "$carpeta/.env" ] || falla "falta $carpeta/.env; se configura a mano en la VPS."
cd "$carpeta"

case "$accion" in
  estado)
    [ "${#partes[@]}" -eq 2 ] || falla "uso: estado <staging|produccion>"
    echo "Entorno: $entorno (rama $rama, proyecto $proyecto)"
    echo "Commit desplegado: $(git rev-parse HEAD)"
    docker compose -p "$proyecto" ps
    ;;

  desplegar)
    [ "${#partes[@]}" -eq 3 ] || falla "uso: desplegar <staging|produccion> <sha>"
    [[ "$commit" =~ ^[0-9a-f]{40}$ ]] || falla "el commit debe ser un SHA completo de 40 caracteres."

    # Un solo despliegue a la vez por entorno (Jenkins y el workflow manual).
    exec 9> "/tmp/vintra-desplegar-${entorno}.lock"
    flock -w 900 9 || falla "otro despliegue de $entorno sigue en curso."

    git fetch --quiet origin "$rama"
    punta="$(git rev-parse "origin/$rama")"
    if [ "$punta" != "$commit" ]; then
      # Llegó un commit más nuevo mientras este build corría: su propio build
      # lo desplegará. No se retrocede el entorno a un commit anterior.
      echo "Omitido: $rama ya está en $punta; este build validó $commit."
      exit 0
    fi

    echo "Desplegando $commit en $entorno ($proyecto)..."
    git reset --hard "$commit"
    # --wait termina con error si un servicio no queda en ejecución (o sano,
    # si tiene healthcheck) en 5 minutos, y entonces el build de Jenkins falla.
    docker compose -p "$proyecto" up -d --build --remove-orphans --wait --wait-timeout 300
    docker compose -p "$proyecto" ps
    docker image prune -f > /dev/null
    echo "Desplegado $commit en $entorno."
    ;;

  *)
    falla "acción no permitida: '${accion}'. Uso: desplegar <staging|produccion> <sha> | estado <staging|produccion>"
    ;;
esac
