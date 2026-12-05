# Jenkins de VINTRA

Registro operativo del servicio configurado para el ticket #154.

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

## Inventario de plugins

El inventario completo de los 100 plugins con sus versiones está en [JENKINS-PLUGINS.md](JENKINS-PLUGINS.md).

- **Agentes:** al 3 de diciembre de 2026 no había contenedores de agentes activos, configuración de nodos persistentes en `$JENKINS_HOME/nodes` ni configuración Docker Cloud en `config.xml`.
- **Puerto de agentes:** `50000/tcp` ya no está publicado en las interfaces del host. El único mapeo del contenedor es `127.0.0.1:8080` hacia `8080/tcp`.

## Verificación tras reinicio

La VPS se reinició el 3 de diciembre de 2026. Tras el arranque, el contenedor Jenkins quedó activo con la política `unless-stopped`, conservó el volumen `jenkins-data`, cargó los jobs y respondió por `https://cintra.qsuene.com`. La petición anónima continúa recibiendo `403`, como corresponde a la protección de acceso.
