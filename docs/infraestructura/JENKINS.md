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
- **Reinicio:** política Docker `unless-stopped`; se comprobó reiniciando el contenedor. No se hizo una prueba de reinicio completo de la VPS.
- **Firewall observado:** UFW permite `22/tcp`, `80/tcp` y `443/tcp`; no tiene una regla de entrada para `8080/tcp`.

## Cuentas y autorización

La estrategia de autorización instalada es Matrix Authorization Strategy `3.3`. Las cuentas nominales de Jenkins son:

- `vintra-admin`
- `vintra-coAdmin`

No se registran contraseñas ni nombres de personas. Verificar y documentar en Jenkins la matriz de permisos asignada a cada una antes de dar por cumplido el criterio de permisos.

## Inventario de plugins

El inventario completo de los 100 plugins con sus versiones está en [JENKINS-PLUGINS.md](JENKINS-PLUGINS.md).

## Pendientes de seguridad y verificación

- Docker publica el puerto de agentes `50000/tcp` en todas las interfaces (`0.0.0.0` y `::`). Si no se usan agentes entrantes, retirar esa publicación; si se usan, limitarla al acceso requerido. No asumir que UFW bloquea puertos publicados por Docker sin comprobarlo.
- Confirmar en la interfaz de Jenkins los permisos exactos de `vintra-admin` y `vintra-coAdmin`.
- Probar un reinicio de la VPS y verificar que Jenkins vuelve a iniciar y conserva su configuración.
