# Jenkins de VINTRA

Registro operativo del servicio Jenkins de VINTRA.

## Acceso y despliegue

- **URL:** `https://cintra.qsuene.com`.
- **Proxy y TLS:** Apache recibe HTTPS en el puerto 443 y reenvía a Jenkins por `127.0.0.1:8080`.
- **Redirección:** HTTP redirige a HTTPS. El certificado de Certbot se emitió para `cintra.qsuene.com` y tiene renovación automática.
- **Acceso anónimo:** la comprobación HTTP devolvió `403` para el usuario anónimo, requiriendo permiso `Overall/Read`.
- **Versión comprobada:** Jenkins `2.580.3`.
- **Imagen:** `jenkins/jenkins:lts`.
- **Persistencia:** volumen Docker `jenkins-data` montado en `/var/jenkins_home`.
- **Reinicio:** política Docker `unless-stopped`. El 3 de diciembre de 2026 se reinició la VPS; Jenkins `2.580.3` volvió a iniciar con el volumen `jenkins-data`, y los logs confirmaron `Loaded all jobs` y `Jenkins is fully up and running`.
- **Firewall observado:** UFW permite `22/tcp`, `80/tcp` y `443/tcp`; no tiene una regla de entrada para `8080/tcp`.

## Cuentas y autorización

La estrategia de autorización instalada es Matrix Authorization Strategy `3.3`. Las cuentas nominales de Jenkins son:

| Cuenta | Permiso global |
| --- | --- |
| `vintra-admin` | `Administer` |
| `vintra-coAdmin` | `Administer` |

No se registran contraseñas ni nombres de personas.

## Credenciales del pipeline

El repositorio VINTRA es público, por lo que Jenkins puede clonarlo por HTTPS sin una credencial de GitHub. El despliegue objetivo se ejecutará desde Jenkins por SSH; la VPS construirá y arrancará los contenedores con Docker Compose. Este flujo no publica imágenes en un registry.

| Uso | Configuración |
| --- | --- |
| Checkout del repositorio | HTTPS público; sin `credentialsId`. |
| Despliegue en la VPS | Credencial creada en el almacén de la carpeta `VINTRA`: ID `vintra-vps-deploy`, tipo **SSH Username with private key**, usuario `vintra_deploy`. **Estado:** pendiente de autorización de la clave pública, prueba de conexión SSH y habilitación segura del despliegue. |
| Registry Docker | No se utiliza; no crear credenciales de registry. |

Actualmente, los workflows de [staging](../../.github/workflows/staging-deploy.yml) y [producción](../../.github/workflows/production-deploy.yml) de GitHub Actions ejecutan el despliegue por SSH. Se mantendrán activos hasta validar en Jenkins el checkout, las pruebas, la construcción y el despliegue.

### Administración y rotación

La credencial `vintra-vps-deploy` está almacenada en el alcance de la carpeta `VINTRA`, pero todavía no está autorizada ni probada para iniciar despliegues. La clave pública asociada debe agregarse a `~/.ssh/authorized_keys` de `vintra_deploy`; no usar una clave de `root`. Jenkins almacena las credenciales de forma cifrada y los pipelines las referencian por ID ([documentación de Jenkins](https://www.jenkins.io/doc/book/using/using-credentials/)). Antes de habilitar el despliegue se debe ejecutar un build controlado que verifique la autenticación y confirme que los comandos limitados al entorno de VINTRA funcionan.

La cuenta `vintra_deploy` pertenece actualmente al grupo `docker`. La membresía en ese grupo otorga control efectivo sobre el daemon Docker y, por lo tanto, privilegios elevados sobre el servidor. Jenkins no debe usar esta credencial para despliegues hasta que se haya confirmado una configuración que limite técnicamente la cuenta a las operaciones autorizadas de VINTRA o se haya reemplazado por un mecanismo con permisos mínimos.

Si se incorpora una etapa de despliegue, el Jenkinsfile debe enlazar la credencial solo en esa etapa mediante `withCredentials`. No imprimir la clave, interpolarla en Groovy ni activar el trazado de comandos. El enmascaramiento de logs ayuda a detectar exposiciones, pero no las impide por completo ([guía de Credentials Binding](https://www.jenkins.io/doc/pipeline/steps/credentials-binding/)).

Para rotarla, autorizar una clave nueva para `vintra_deploy`, actualizar el valor conservando el ID `vintra-vps-deploy`, validar el despliegue y revocar la clave anterior. Registrar responsable y fecha, nunca el valor privado.

## Inventario de plugins

El inventario completo de los 100 plugins con sus versiones está en [JENKINS-PLUGINS.md](JENKINS-PLUGINS.md).

- **Agentes:** al 3 de diciembre de 2026 no había contenedores de agentes activos, configuración de nodos persistentes en `$JENKINS_HOME/nodes` ni configuración Docker Cloud en `config.xml`.
- **Puerto de agentes:** `50000/tcp` ya no está publicado en las interfaces del host. El único mapeo del contenedor es `127.0.0.1:8080` hacia `8080/tcp`.

## Verificación tras reinicio

La VPS se reinició el 3 de diciembre de 2026. Tras el arranque, el contenedor Jenkins quedó activo con la política `unless-stopped`, conservó el volumen `jenkins-data`, cargó los jobs y respondió por `https://cintra.qsuene.com`. La petición anónima continúa recibiendo `403`, como corresponde a la protección de acceso.

## Pipeline de CI

El pipeline está versionado en [`Jenkinsfile`](../../Jenkinsfile), en la raíz del repositorio. Valida backend y frontend con los scripts de sus `package.json`, igual que GitHub Actions, y al final construye las imágenes Docker de `database`, `backend` y `frontend` (ver [Imágenes Docker](#imágenes-docker)).

### Etapas

Las etapas se ejecutan en este orden. Si un comando falla, la etapa queda en rojo, las siguientes se omiten y el log termina con `CI de VINTRA falló en la etapa: <nombre>`.

| Etapa | Comando | Imagen |
| --- | --- | --- |
| Checkout | `checkout scm` y comprobación de que `HEAD` es el commit del build | — |
| Backend: instalar dependencias | `npm ci` | `node:24-bookworm` |
| Backend: lint | `npm run lint` | `node:24-bookworm` |
| Backend: pruebas unitarias y cobertura | `npm run test:cov -- --runInBand` | `node:24-bookworm` |
| Backend: pruebas e2e | `npm run test:e2e:prepare` y `npm run test:e2e -- --runInBand` | `node:24-bookworm` + `postgis/postgis:16-3.6` |
| Backend: build | `npm run build` | `node:24-bookworm` |
| Frontend: instalar dependencias | `npm ci` | `node:22-bookworm` |
| Frontend: lint | `npm run lint` | `node:22-bookworm` |
| Frontend: pruebas | `npm test` | `node:22-bookworm` |
| Frontend: build | `npm run build` | `node:22-bookworm` |
| Imagen Docker: database | `docker buildx build` con `database/Dockerfile` | Agente de Jenkins (cliente `docker`) |
| Imagen Docker: backend | `docker buildx build` con `backend/Dockerfile` | Agente de Jenkins (cliente `docker`) |
| Imagen Docker: frontend | `docker buildx build` con `frontend/Dockerfile` | Agente de Jenkins (cliente `docker`) |

Cada comando corre en un contenedor desechable de Node.js, por lo que el job no depende de Node, npm ni PostgreSQL instalados en Jenkins. Para las pruebas e2e se levanta una base PostGIS temporal en una red Docker propia del build, con los valores de prueba de `e2e.env.example`; la base y la red se eliminan al terminar, aunque las pruebas fallen.

### Resultados de pruebas

Jest (con `jest-junit`) y Vitest generan reportes JUnit que el plugin JUnit publica en cada build:

- `backend/reports/junit/backend-unit.xml`
- `backend/reports/junit/backend-e2e.xml`
- `frontend/reports/junit/frontend.xml`

Se consultan en la página del build, en **Test Result**, y la tendencia aparece en la página del job.

### Requisitos en el servidor

- **Acceso a Docker desde Jenkins.** El pipeline usa el plugin Docker Pipeline, ya instalado. Como Jenkins corre en el contenedor `jenkins/jenkins:lts`, ese contenedor necesita el cliente `docker` y acceso al socket del daemon (`/var/run/docker.sock`). La imagen oficial no trae el cliente, así que hay que usar una imagen derivada que lo instale. Igual que con el grupo `docker`, este acceso equivale a privilegios elevados sobre la VPS. La primera etapa ejecuta `docker version` y falla con un mensaje claro si falta.
- **BuildKit.** Las etapas de imágenes usan `docker buildx build`, porque `database/Dockerfile` usa `COPY --chmod`, que requiere BuildKit. La imagen derivada de Jenkins debe instalar, además del cliente, el paquete `docker-buildx-plugin`. Si falta, la etapa `Imagen Docker: database` falla con el error de Docker.
- **Descarga de imágenes.** La VPS debe poder descargar `node:24-bookworm`, `node:22-bookworm`, `postgis/postgis:16-3.6`, `node:24-alpine`, `node:22-alpine` y `nginx:alpine` desde Docker Hub. Quedan en caché después del primer build.
- **Disco.** Las imágenes del build se borran al terminar, pero las imágenes base y la caché de BuildKit se conservan. Si el disco se llena, liberar la caché con `docker builder prune` y revisar el uso con `docker system df`.
- **Plugins usados:** Pipeline, Docker Pipeline, Git, JUnit, Timestamper y Workspace Cleanup; todos figuran en el [inventario](JENKINS-PLUGINS.md).

### Imágenes Docker

Las tres últimas etapas construyen las imágenes de VINTRA con los `Dockerfile` existentes y el mismo contexto que `docker-compose.yml` (la carpeta de cada servicio). Así se comprueba que lo que se desplegará con Docker Compose también se puede construir desde Jenkins.

**Etiqueta.** Cada imagen se etiqueta como `vintra-<servicio>:<SHA completo del commit>`, por ejemplo `vintra-backend:9a362b1…`, y lleva las etiquetas OCI `org.opencontainers.image.revision` (el commit), `org.opencontainers.image.source` (el repositorio) y `org.opencontainers.image.title`. El log del build muestra el ID de cada imagen construida. Para consultar el commit de origen de una imagen:

```bash
docker image inspect --format '{{ index .Config.Labels "org.opencontainers.image.revision" }}' vintra-backend:<sha>
```

**Fallos.** Si Docker no puede construir una imagen, la etapa `Imagen Docker: <servicio>` queda en rojo con el error de Docker en el log, las siguientes se omiten y el mensaje final indica la etapa.

**Política de construcción y publicación:**

| Tema | Decisión |
| --- | --- |
| Cuándo se construyen | En cada build de cualquier rama o PR, después de que pasen las pruebas. |
| Publicación en un registry | **No se publican.** VINTRA no usa registry ([credenciales del pipeline](#credenciales-del-pipeline)); la VPS construye sus imágenes con Docker Compose. |
| Imágenes del build | Se borran en `cleanup` al terminar, aunque el build falle, para no llenar el disco. |
| Credenciales | Ninguna. El `Jenkinsfile` no usa credenciales, y los build args (`VITE_API_URL`, `VITE_BASE_PATH`) no son secretos. Ningún build arg debe llevar un secreto, porque queda en el log y en el historial de la imagen. |
| Despliegue | El pipeline no despliega en ningún entorno, desde ninguna rama. |
| Frontend | `VITE_API_URL` queda fija al compilar, así que la imagen de CI usa `http://localhost:3002` (como `.env.example`) y no sirve para staging ni producción: cada entorno compila su frontend con su propio valor. |

Si más adelante se decide publicar en un registry, la publicación debe limitarse a `develop` y `main` (`when { anyOf { branch 'develop'; branch 'main' } }`), y las credenciales deben enlazarse solo en esa etapa con `withCredentials` y `docker login --password-stdin`, nunca como argumento visible. Cada entorno también necesitaría su propia imagen de frontend. Ese cambio se tramita en un Issue aparte.

**Reproducibilidad.** El mismo commit produce imágenes con el mismo código y la misma etiqueta. Las imágenes base se referencian por tags que pueden actualizarse (`node:24-alpine`, `node:22-alpine`, `nginx:alpine`, `postgis/postgis:16-3.6`), así que el digest puede cambiar entre builds del mismo commit. Para que sea idéntico byte a byte habría que fijar esas bases por digest en los `Dockerfile`.

### Crear el job

1. En la carpeta `VINTRA`, crear un item **Multibranch Pipeline** llamado `VINTRA`.
2. En **Branch Sources**, agregar **GitHub** con la URL `https://github.com/Univalle-P-I/VINTRA.git`. El repositorio es público y no necesita credencial para clonar (ver la nota sobre la API más abajo).
3. En **Behaviors**, dejar:
   - **Discover branches:** *Exclude branches that are also filed as PRs*. Una rama con PR abierto se construye una sola vez, como PR.
   - **Discover pull requests from origin:** *Merging the pull request with the current target branch revision*. Se prueba el resultado de fusionar el PR con su rama destino.
   - **Discover pull requests from forks:** *Merging…* y **Trust** en *From users with Admin or Write permission*. Como el pipeline usa el socket de Docker, un PR de un fork ajeno debe usar el `Jenkinsfile` de la rama destino y no el suyo.
   - **Filter by name (with wildcards):** **Include** `develop main PR-*` y **Exclude** vacío. Solo `develop`, `main` y los PR tienen job; un push a una rama de trabajo sin PR no dispara nada.
4. En **Build Configuration**, dejar **by Jenkinsfile** con **Script Path** `Jenkinsfile`.
5. En **Scan Multibranch Pipeline Triggers**, marcar **Periodically if not otherwise run** con intervalo de **1 day**. Es solo un respaldo por si se pierde un webhook.
6. Guardar y ejecutar **Scan Multibranch Pipeline Now**. Jenkins debe listar `develop`, `main` y un job `PR-<número>` por cada PR abierto que tenga el `Jenkinsfile`.

El pipeline no despliega en ningún entorno, desde ninguna rama. El despliegue sigue en GitHub Actions (solo con push a `develop` y `main`) hasta habilitar la credencial `vintra-vps-deploy`.

### Disparo automático desde GitHub (webhook)

Jenkins recibe los eventos de GitHub en `https://cintra.qsuene.com/github-webhook/`. Esa ruta la atiende el plugin de GitHub de Jenkins sin iniciar sesión, y Apache ya la reenvía junto con el resto del sitio.

**Política de ejecución acordada:**

| Evento en GitHub | ¿Dispara Jenkins? |
| --- | --- |
| Push a `develop` o `main` (incluye la fusión de un PR) | Sí, en el job de esa rama |
| PR abierto, sincronizado (push nuevo) o reabierto | Sí, en el job `PR-<número>` |
| Push a una rama de trabajo sin PR | No, por el filtro `develop main PR-*` |
| PR desde un fork de alguien sin permiso de escritura | Sí, pero con el `Jenkinsfile` de la rama destino |

Ningún evento despliega ni modifica staging o producción: el `Jenkinsfile` no tiene etapas de despliegue.

**Configuración en GitHub** (requiere permiso de administración del repositorio):

1. **Settings → Webhooks → Add webhook**.
2. **Payload URL:** `https://cintra.qsuene.com/github-webhook/` (con la barra final).
3. **Content type:** `application/json`.
4. **Secret:** una cadena aleatoria, por ejemplo `openssl rand -hex 32`. No se registra en el repositorio.
5. **Which events:** *Let me select individual events* → **Pushes** y **Pull requests**.
6. **Active** marcado → **Add webhook**.

**Configuración en Jenkins:**

1. En el almacén de credenciales global, crear una credencial **Secret text** con ID `vintra-github-webhook-secret` y el mismo valor del campo **Secret** del webhook.
2. **Manage Jenkins → System → GitHub → Advanced → Shared secrets:** agregar `vintra-github-webhook-secret`. Así Jenkins rechaza peticiones que no vengan firmadas por GitHub.

**API de GitHub:** sin credencial, el origen GitHub consulta la API como anónimo (60 peticiones por hora) y los escaneos pueden quedar en espera. Si pasa, agregar en **Branch Sources** una credencial con un token de GitHub de solo lectura sobre este repositorio (Issue #155). El token nunca va en el `Jenkinsfile`.

**Qué registra cada build:**

- La descripción del build muestra `<rama> @ <commit corto>`.
- La etapa **Checkout** imprime el commit, autor, mensaje y rama, y para un PR su número con `rama -> destino`.
- La página del build indica qué lo disparó, por ejemplo *Push event to branch develop* o *Pull request #N opened*.
- Al final, el log imprime `Resumen: rama <rama>, commit <sha>, resultado <SUCCESS|FAILURE|…>`.

### Probar el disparo

1. Crear una rama de prueba desde `develop`, hacer un commit vacío (`git commit --allow-empty -m "ci: prueba de webhook"`) y subirla **sin abrir PR**. En Jenkins no debe aparecer ningún build nuevo: la rama no está en el filtro.
2. Abrir un PR en borrador desde esa rama hacia `develop`. En unos segundos debe aparecer el job `PR-<número>` con un build cuyo origen es el PR.
3. En GitHub, **Settings → Webhooks →** el webhook → **Recent Deliveries:** las entregas deben tener respuesta `200`.
4. Subir otro commit vacío a la rama: el mismo job `PR-<número>` debe ejecutar un build nuevo.
5. Cerrar el PR sin fusionar y borrar la rama. Registrar en el Issue el número del PR, los builds y las capturas de **Recent Deliveries**.
