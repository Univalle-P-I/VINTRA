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
