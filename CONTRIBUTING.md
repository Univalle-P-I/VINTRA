# Contribuir a VINTRA

Esta guía describe el flujo vigente del repositorio. Las instrucciones de instalación y validación deben corresponder a las carpetas actuales del proyecto; si cambian los scripts o workflows, actualiza esta guía en el mismo PR.

## Preparación

```powershell
git clone https://github.com/Univalle-P-I/VINTRA.git
cd VINTRA
```

Configura `user.name` y `user.email` una sola vez si Git aún no conoce tu identidad.

## Estrategia de ramas

- `main` conserva la versión estable destinada a producción.
- `develop` integra el trabajo en curso y se promueve a `main` mediante Pull Request.
- Las ramas `feat/`, `fix/`, `docs/` o `task/` nacen de `develop` y regresan a ella mediante Pull Request.

## Flujo de trabajo

1. Actualiza `develop` y crea una rama de trabajo desde esa base.
2. Incluye el identificador de la tarjeta Trello enlazada desde el Issue en el nombre de rama, usando `feat/`, `fix/` o `docs/`, por ejemplo `feat/TRELLO-123-nombre-corto`. Si no existe una tarjeta aplicable, acuerda la referencia con Producto/Integración antes de crear la rama; no atribuyas a una tarjeta relacionada un alcance que no tiene.
3. Mantén el cambio acotado al Issue y no incluyas archivos locales ajenos. Usa commits pequeños con prefijos `feat:`, `fix:`, `docs:`, `test:` o `chore:`.
4. Abre un Pull Request hacia `develop`, enlaza el Issue (`Closes #56` cuando corresponda) y la tarjeta Trello, asigna una persona revisora y registra validaciones reales.
5. Atiende los comentarios y checks. Marca el Issue como terminado solo después de integrar el PR y satisfacer sus criterios.

```powershell
git switch develop
git pull origin develop
git switch -c feat/TRELLO-123-nombre-corto
```

No uses `git add .` en un árbol con otros cambios locales. Selecciona explícitamente los archivos del PR.

## Validaciones locales

Desde `frontend/`, con Node/npm disponibles:

```powershell
npm ci
npm run lint
npm run typecheck
npm test
npm run build
```

Los tipos de la API del frontend se generan desde `docs/openapi.yaml` en
`frontend/src/api/schema.d.ts`. Si tu cambio modifica el contrato, ejecuta
`npm run api:types` desde `frontend/` e incluye el archivo regenerado en el mismo
PR; la CI falla si no coincide con el contrato.

Desde `backend/`, con Node.js y npm disponibles:

```powershell
npm ci
npm run lint
npm test -- --runInBand
if (-not (Test-Path ..\.env.e2e)) { Copy-Item ..\e2e.env.example ..\.env.e2e }
npm run test:e2e:prepare
npm run test:e2e -- --runInBand
npm run build
```

El backend usa NestJS y estos scripts están definidos en `backend/package.json`.
Configura `.env.e2e` para apuntar a una base PostGIS vacía llamada `vintra_test`;
los scripts E2E rechazan otro nombre para proteger la base de desarrollo. El
workflow reutilizable `backend.yml` ejecuta lint, pruebas unitarias con
cobertura, pruebas e2e con PostgreSQL y compilación. Ejecuta únicamente
validaciones pertinentes al cambio y copia sus resultados en el PR. Para
documentación/configuración, revisa también `git diff --check` y Markdown lint.

## Pull Request y evidencia

- Describe objetivo, alcance, decisiones y archivos afectados.
- Enlaza el Issue de origen y la tarjeta Trello correspondiente (si aplica).
- Registra comandos y resultados; nunca afirmes que una comprobación pasó si no se ejecutó.
- Adjunta captura para cambios visuales. Para backend, datos o CI, usa resultados/logs sanitizados; para documentación, el diff revisado es evidencia suficiente.
- Solicita revisión a alguien distinto del autor. No fusiones con checks fallidos o criterios pendientes.

## Revisión y aprobación

- Se requiere al menos una aprobación antes de integrar un PR hacia `develop` o `main`.
- Si se agregan commits después de una aprobación, solicita una nueva revisión.
- Mantén el identificador y el enlace de la tarjeta de Trello durante todo el desarrollo.
- Atiende los defectos y problemas de integración antes del merge; acuerda las mejoras menores pendientes con el equipo.
- No elimines la rama ni uses force-push mientras su PR siga abierto.
- Marca la tarea como terminada después de la aprobación, la integración y la validación de sus criterios.

## Automatizaciones disponibles

El workflow `ci.yml` verifica espacios en blanco, lint de Markdown, enlaces del README y llama a los workflows reutilizables de backend y frontend en PR hacia `develop` y `main`. El de frontend ejecuta lint, verificación de tipos, comprobación de que los tipos de la API corresponden al contrato, pruebas y compilación. Verifica el estado de cada job en el PR: que el workflow exista no demuestra por sí solo que el backend se haya compilado o probado.

Jenkins (`https://cintra.qsuene.com`) ejecuta el [`Jenkinsfile`](Jenkinsfile) en cada PR y en cada push a `develop` y `main`: pruebas, compilación e imágenes Docker. Cuando un PR se fusiona en `develop` o `main` y el build de esa rama pasa, Jenkins despliega en staging o producción. Si el build falla, no se despliega nada: revisa la etapa en rojo y corrige con un PR nuevo. Los workflows `staging-deploy.yml` y `production-deploy.yml` solo se ejecutan a mano, como respaldo. Detalles en [JENKINS.md](docs/infraestructura/JENKINS.md#despliegue).
