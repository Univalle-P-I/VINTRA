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

El pipeline está versionado en [`Jenkinsfile`](../../Jenkinsfile), en la raíz del repositorio. Valida backend y frontend con los scripts de sus `package.json`, igual que GitHub Actions.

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

Cada comando corre en un contenedor desechable de Node.js, por lo que el job no depende de Node, npm ni PostgreSQL instalados en Jenkins. Para las pruebas e2e se levanta una base PostGIS temporal en una red Docker propia del build, con los valores de prueba de `e2e.env.example`; la base y la red se eliminan al terminar, aunque las pruebas fallen.

### Resultados de pruebas

Jest (con `jest-junit`) y Vitest generan reportes JUnit que el plugin JUnit publica en cada build:

- `backend/reports/junit/backend-unit.xml`
- `backend/reports/junit/backend-e2e.xml`
- `frontend/reports/junit/frontend.xml`

Se consultan en la página del build, en **Test Result**, y la tendencia aparece en la página del job.

### Requisitos en el servidor

- **Acceso a Docker desde Jenkins.** El pipeline usa el plugin Docker Pipeline, ya instalado. Como Jenkins corre en el contenedor `jenkins/jenkins:lts`, ese contenedor necesita el cliente `docker` y acceso al socket del daemon (`/var/run/docker.sock`). La imagen oficial no trae el cliente, así que hay que usar una imagen derivada que lo instale. Igual que con el grupo `docker`, este acceso equivale a privilegios elevados sobre la VPS. La primera etapa ejecuta `docker version` y falla con un mensaje claro si falta.
- **Descarga de imágenes.** La VPS debe poder descargar `node:24-bookworm`, `node:22-bookworm` y `postgis/postgis:16-3.6` desde Docker Hub. Quedan en caché después del primer build.
- **Plugins usados:** Pipeline, Docker Pipeline, Git, JUnit, Timestamper y Workspace Cleanup; todos figuran en el [inventario](JENKINS-PLUGINS.md).

### Crear el job

1. En la carpeta `VINTRA`, crear un item **Multibranch Pipeline**.
2. En **Branch Sources**, agregar **GitHub** con la URL `https://github.com/Univalle-P-I/VINTRA.git`. El repositorio es público y no necesita credencial.
3. En **Build Configuration**, dejar **by Jenkinsfile** con **Script Path** `Jenkinsfile`.
4. Guardar y ejecutar **Scan Multibranch Pipeline Now**. Jenkins crea un job por cada rama que tenga el `Jenkinsfile`.

El pipeline no despliega. El despliegue sigue en GitHub Actions hasta habilitar la credencial `vintra-vps-deploy`.
