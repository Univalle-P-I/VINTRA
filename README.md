<!-- markdownlint-disable MD033 MD041 -->

<div align="center">

  <img src="docs/assets/logo-vintra.png" alt="Logo de VINTRA" width="240">

  <p><strong>VINTRA · Rutas coordinadas, información clara para la recolección.</strong></p>
  <p>Proyecto piloto para Buenaventura, Colombia</p>

  <p>
    <img src="https://img.shields.io/badge/Estado-En%20desarrollo-2f7d3b?style=for-the-badge" alt="Estado: en desarrollo">
    <img src="https://img.shields.io/badge/Frontend-React%20%2B%20Vite-149eca?style=for-the-badge&amp;logo=react&amp;logoColor=white" alt="Frontend: React y Vite">
    <img src="https://img.shields.io/badge/Backend-NestJS-E0234E?style=for-the-badge&amp;logo=nestjs&amp;logoColor=white" alt="Backend: NestJS">
    <img src="https://img.shields.io/badge/Base%20de%20datos-PostgreSQL-4169e1?style=for-the-badge&amp;logo=postgresql&amp;logoColor=white" alt="Base de datos: PostgreSQL">
  </p>

  <p>
    <a href="https://vintra.qsuene.com/dev"><strong>Explorar VINTRA en desarrollo</strong></a>
    &nbsp;·&nbsp;
    <a href="docs/README.md">Documentación</a>
    &nbsp;·&nbsp;
    <a href="CONTRIBUTING.md">Contribuir</a>
  </p>

  <p><em>El entorno enlazado corresponde a staging y sigue la rama develop.</em></p>

</div>

<!-- markdownlint-enable MD033 MD041 -->

---

## Guía rápida para conocer VINTRA

- [Qué es VINTRA](#qué-es-vintra)
- [Alcance actual](#alcance-actual)
- [Arquitectura y tecnologías](#arquitectura-y-tecnologías)
- [Iniciar en local](#iniciar-en-local)
- [Modo desarrollo (Vite en 5173)](#modo-desarrollo-vite-en-5173)
- [Documentación del proyecto](#documentación-del-proyecto)
- [Estructura del repositorio](#estructura-del-repositorio)
- [Cómo contribuir](#cómo-contribuir)

## Qué es VINTRA

VINTRA es una plataforma web para mejorar la planificación y el seguimiento de rutas de recolección de residuos sólidos en Buenaventura. Su objetivo es apoyar la coordinación del servicio de aseo y facilitar información oportuna sobre la operación.

## Alcance actual

El repositorio ya contiene una aplicación web con inicio de sesión, paneles operativos y un mapa. La API incluye módulos para rutas y barrios, vehículos, personal, cuadrillas, disponibilidad y horarios. El proyecto continúa en desarrollo; la disponibilidad de cada módulo en el entorno compartido depende del despliegue vigente.

| Área | Alcance en el repositorio |
| --- | --- |
| Rutas y mapa | Consulta y organización de macrorutas, microrutas y barrios asociados. |
| Operación | Recursos para gestionar vehículos, personal, cuadrillas, horarios y disponibilidad. |
| Acceso | Inicio de sesión y autorización por roles. |

El contrato de la API y sus rutas están descritos en la [especificación de la API](docs/API_SPECIFICATION.md).

## Arquitectura y tecnologías

La interfaz se comunica con la API REST; el backend gestiona las operaciones y accede a PostgreSQL mediante TypeORM.

```mermaid
flowchart LR
    O[Operador] --> F["Frontend<br/>React + Vite"]
    F -->|API REST| B["Backend<br/>Node.js + NestJS"]
    B -->|TypeORM| D[(PostgreSQL)]
```

| Componente | Tecnologías |
| --- | --- |
| Frontend | React, TypeScript, Vite y Leaflet |
| Backend | Node.js, NestJS y TypeScript |
| Datos | PostgreSQL y TypeORM |
| Entorno local | Docker Compose |

## Iniciar en local

Necesitas Docker y Docker Compose. Desde la raíz del repositorio, ejecuta:

```sh
cp .env.example .env
docker compose up --build
```

Cuando los contenedores estén listos, abre `http://localhost:5174`. Para detenerlos, ejecuta:

```sh
docker compose down
```

## Modo desarrollo (Vite en 5173)

Para ejecutar la API y el frontend fuera de Docker, prepara PostgreSQL desde la raíz del repositorio:

```sh
cp .env.example .env
docker compose up -d database
```

En una terminal, inicia el backend:

```powershell
cd backend
npm ci
$env:CORS_ORIGIN = 'http://localhost:5173,http://127.0.0.1:5173'
npm run start:dev
```

En otra terminal, inicia el frontend:

```powershell
cd frontend
npm ci
npm run dev
```

Abre `http://localhost:5173`. En Bash, define el origen CORS al iniciar el backend:

```sh
cd backend
CORS_ORIGIN=http://localhost:5173,http://127.0.0.1:5173 npm run start:dev
```

Para detener PostgreSQL sin borrar los datos, ejecuta `docker compose stop database` desde la raíz.

## Documentación del proyecto

| Guía | Contenido |
| --- | --- |
| [Índice de documentación](docs/README.md) | Guías organizadas por área del proyecto. |
| [Arquitectura](docs/arquitectura/README.md) | Componentes y relaciones del sistema. |
| [Contrato de API](docs/API_SPECIFICATION.md) | Rutas, solicitudes y respuestas de la API. |
| [Backend](backend/README.md) | Desarrollo y operación de la API. |
| [Frontend](frontend/README.md) | Desarrollo de la aplicación web. |
| [Infraestructura y despliegue](docs/infraestructura/VPS.md) | Entornos, URLs y proceso de despliegue. |
| [Contribución](CONTRIBUTING.md) | Ramas, Pull Requests y validaciones del equipo. |
| [Licencia](LICENSE) | Licencia Apache 2.0. |

## Estructura del repositorio

```text
.
├── .github/          # Flujos de CI y plantillas
├── backend/          # API NestJS
├── database/         # PostgreSQL y apoyo local
├── docs/             # Documentación y contrato de API
├── frontend/         # Aplicación React y Vite
├── infrastructure/   # Recursos de infraestructura
├── docker-compose.yml  # Entorno local integrado
├── Jenkinsfile       # Validación y despliegue
├── CONTRIBUTING.md   # Flujo de colaboración
└── README.md         # Guía principal
```

## Cómo contribuir

Las ramas de trabajo parten de **develop** y se integran mediante Pull Request hacia esa misma rama. Antes de abrirlo, sigue el flujo y las validaciones descritas en [CONTRIBUTING.md](CONTRIBUTING.md).

La rama **develop** se despliega en staging; **main** corresponde a producción. Consulta la [guía de infraestructura](docs/infraestructura/VPS.md) para ver los entornos y detalles del despliegue.

---

VINTRA · Coordinación de rutas de recolección para Buenaventura.
