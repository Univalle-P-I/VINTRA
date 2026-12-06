// Pipeline de integración continua de VINTRA.
//
// Obtiene el commit que disparó el build y valida backend y frontend con los
// mismos scripts de package.json que usa GitHub Actions. Cada comando corre en
// un contenedor oficial de Node.js, así que el job no depende de Node, npm ni
// PostgreSQL instalados a mano en Jenkins: solo necesita acceso a Docker
// (ver docs/infraestructura/JENKINS.md, sección "Pipeline de CI").
//
// Después construye las imágenes Docker de database, backend y frontend con
// sus Dockerfile, etiquetadas con el SHA del commit. No las publica en ningún
// registry: solo comprueba que se pueden construir (ver "Imágenes Docker" en
// docs/infraestructura/JENKINS.md).
//
// Si todo pasó y el build es de develop o main, despliega ese commit en staging
// o producción por SSH (ver "Despliegue" en docs/infraestructura/JENKINS.md).
// Los builds de Pull Requests nunca despliegan.
//
// Las etapas se ejecutan en orden. Si un comando termina con error, la etapa
// queda en rojo, las siguientes se omiten y el log final indica cuál falló.

pipeline {
  agent any

  options {
    // El checkout se hace en su propia etapa para que quede visible.
    skipDefaultCheckout(true)
    // La VPS tiene 1 vCPU: no correr dos builds de la misma rama a la vez.
    disableConcurrentBuilds()
    timestamps()
    // Incluye el despliegue, que reconstruye los contenedores del entorno.
    timeout(time: 60, unit: 'MINUTES')
    buildDiscarder(logRotator(numToKeepStr: '20'))
  }

  environment {
    // Mismas versiones de Node.js que GitHub Actions y los Dockerfile.
    BACKEND_NODE_IMAGE = 'node:24-bookworm'
    FRONTEND_NODE_IMAGE = 'node:22-bookworm'
    POSTGIS_IMAGE = 'postgis/postgis:16-3.6'

    CI = 'true'
    // Caché de npm dentro del workspace: los contenedores corren con el
    // usuario de Jenkins y no pueden escribir en /.npm.
    NPM_CONFIG_CACHE = "${WORKSPACE}/.npm-cache"
    NPM_CONFIG_AUDIT = 'false'
    NPM_CONFIG_FUND = 'false'
    NPM_CONFIG_UPDATE_NOTIFIER = 'false'

    // Base de datos desechable para las pruebas e2e. Son los mismos valores de
    // prueba de .github/workflows/backend.yml y e2e.env.example; no son
    // credenciales de ningún entorno real.
    POSTGRES_DB = 'vintra_test'
    POSTGRES_USER = 'vintra_test'
    POSTGRES_PASSWORD = 'vintra_test_password'
    DB_HOST = 'postgres'
    DB_PORT = '5432'
    JWT_SECRET = 'vintra-ci-test-secret-at-least-32-characters-100-real-no-fake-20-18'
    RUN_DB_E2E = 'true'

    // Reportes JUnit que Jenkins publica en cada build.
    JEST_JUNIT_OUTPUT_DIR = 'reports/junit'

    // Imágenes Docker: <prefijo>-<servicio>:<SHA completo del commit>.
    IMAGE_PREFIX = 'vintra'
    // El frontend fija la URL de la API al compilar. Estas imágenes solo
    // verifican la construcción, así que usan los valores de .env.example;
    // cada entorno del VPS compila su frontend con su propio VITE_API_URL.
    CI_VITE_API_URL = 'http://localhost:3002'
    CI_VITE_BASE_PATH = '/'

    // Despliegue: Jenkins corre en un contenedor de la misma VPS y llega al
    // host por la puerta de enlace de la red bridge de Docker. La clave de la
    // credencial solo puede ejecutar /usr/local/bin/vintra-desplegar.
    DEPLOY_HOST = '172.17.0.1'
    DEPLOY_CREDENTIALS_ID = 'vintra-vps-deploy'
  }

  stages {
    stage('Checkout') {
      steps {
        script {
          registrarFallo {
            def scmVars = checkout scm
            env.GIT_COMMIT = scmVars.GIT_COMMIT
            def head = sh(script: 'git rev-parse HEAD', returnStdout: true).trim()
            if (env.GIT_COMMIT && head != env.GIT_COMMIT) {
              error "El workspace está en ${head}, pero el build corresponde a ${env.GIT_COMMIT}."
            }
            sh 'git log -1 --format="Commit: %H%nAutor: %an%nMensaje: %s"'
            // Qué disparó el build: rama o Pull Request (Multibranch define
            // CHANGE_ID, CHANGE_BRANCH y CHANGE_TARGET solo en los PR).
            echo "Rama: ${env.BRANCH_NAME ?: env.GIT_BRANCH ?: 'desconocida'}"
            if (env.CHANGE_ID) {
              echo "Pull Request: #${env.CHANGE_ID} (${env.CHANGE_BRANCH} -> ${env.CHANGE_TARGET})"
            }
            currentBuild.description = "${env.BRANCH_NAME ?: env.GIT_BRANCH ?: ''} @ ${head.substring(0, 7)}".trim()
            // Falla aquí, con un mensaje claro, si Jenkins no puede usar Docker.
            sh 'docker version --format "Docker {{.Server.Version}}"'
          }
        }
      }
    }

    stage('Backend: instalar dependencias') {
      steps {
        script { enNode(env.BACKEND_NODE_IMAGE, 'backend', 'npm ci', '') }
      }
    }

    stage('Backend: lint') {
      steps {
        script { enNode(env.BACKEND_NODE_IMAGE, 'backend', 'npm run lint', '') }
      }
    }

    stage('Backend: pruebas unitarias y cobertura') {
      environment {
        JEST_JUNIT_OUTPUT_NAME = 'backend-unit.xml'
      }
      steps {
        script {
          // Mismo comando que backend.yml (npm run test:cov -- --runInBand),
          // más los reporters para publicar el resultado en Jenkins.
          enNode(env.BACKEND_NODE_IMAGE, 'backend',
            'npm run test:cov -- --runInBand --ci --reporters=default --reporters=jest-junit', '')
        }
      }
      post {
        always {
          junit allowEmptyResults: true, testResults: 'backend/reports/junit/backend-unit.xml'
        }
      }
    }

    stage('Backend: pruebas e2e') {
      environment {
        JEST_JUNIT_OUTPUT_NAME = 'backend-e2e.xml'
      }
      steps {
        script {
          conPostgis { String argsRed ->
            enNode(env.BACKEND_NODE_IMAGE, 'backend', '''
              npm run test:e2e:prepare
              npm run test:e2e -- --runInBand --ci --reporters=default --reporters=jest-junit
            ''', argsRed)
          }
        }
      }
      post {
        always {
          junit allowEmptyResults: true, testResults: 'backend/reports/junit/backend-e2e.xml'
        }
      }
    }

    stage('Backend: build') {
      steps {
        script { enNode(env.BACKEND_NODE_IMAGE, 'backend', 'npm run build', '') }
      }
    }

    stage('Frontend: instalar dependencias') {
      steps {
        script { enNode(env.FRONTEND_NODE_IMAGE, 'frontend', 'npm ci', '') }
      }
    }

    stage('Frontend: lint') {
      steps {
        script { enNode(env.FRONTEND_NODE_IMAGE, 'frontend', 'npm run lint', '') }
      }
    }

    stage('Frontend: pruebas') {
      steps {
        script {
          enNode(env.FRONTEND_NODE_IMAGE, 'frontend',
            'npm test -- --reporter=default --reporter=junit --outputFile.junit=reports/junit/frontend.xml', '')
        }
      }
      post {
        always {
          junit allowEmptyResults: true, testResults: 'frontend/reports/junit/frontend.xml'
        }
      }
    }

    stage('Frontend: build') {
      steps {
        script { enNode(env.FRONTEND_NODE_IMAGE, 'frontend', 'npm run build', '') }
      }
    }

    stage('Imagen Docker: database') {
      steps {
        script { construirImagen('database', [:]) }
      }
    }

    stage('Imagen Docker: backend') {
      steps {
        script { construirImagen('backend', [:]) }
      }
    }

    stage('Imagen Docker: frontend') {
      steps {
        script {
          construirImagen('frontend', [
            VITE_API_URL  : env.CI_VITE_API_URL,
            VITE_BASE_PATH: env.CI_VITE_BASE_PATH
          ])
        }
      }
    }

    // Solo llega aquí si todas las etapas anteriores pasaron.
    stage('Despliegue') {
      when {
        beforeAgent true
        anyOf { branch 'develop'; branch 'main' }
      }
      steps {
        script { desplegar(env.BRANCH_NAME == 'main' ? 'produccion' : 'staging') }
      }
    }
  }

  post {
    always {
      // Resumen final para el historial del job: rama, commit y resultado.
      echo "Resumen: rama ${env.BRANCH_NAME ?: 'desconocida'}, commit ${env.GIT_COMMIT ?: 'desconocido'}, resultado ${currentBuild.currentResult}."
    }
    success {
      echo "CI de VINTRA aprobado para ${env.GIT_COMMIT ?: 'el commit actual'}."
      echo "Imágenes construidas: ${env.IMAGENES_CONSTRUIDAS ?: 'ninguna'}"
    }
    failure {
      echo "CI de VINTRA falló en la etapa: ${env.ETAPA_FALLIDA ?: 'no identificada (revisa la vista de etapas)'}."
    }
    cleanup {
      // Las imágenes de CI no se publican ni se despliegan (el despliegue las
      // construye con Docker Compose en la VPS): se borran para no llenar
      // el disco de la VPS. Las capas base quedan en caché para el siguiente build.
      script {
        if (env.IMAGENES_CONSTRUIDAS) {
          sh "docker image rm ${env.IMAGENES_CONSTRUIDAS} || true"
        }
      }
      // Conserva la caché de npm entre builds; el resto del workspace se borra.
      cleanWs(deleteDirs: true, disableDeferredWipeout: true, notFailBuild: true,
        patterns: [[pattern: '.npm-cache/**', type: 'EXCLUDE']])
    }
  }
}

// Ejecuta un comando dentro de un contenedor de Node.js, en la carpeta indicada
// del repositorio. El workspace se monta en el contenedor, así que lo que
// instala o genera (node_modules, dist, reportes) queda disponible para las
// etapas siguientes.
void enNode(String imagen, String carpeta, String comando, String argsDocker) {
  registrarFallo {
    docker.image(imagen).inside(argsDocker) {
      dir(carpeta) {
        sh comando
      }
    }
  }
}

// Levanta PostgreSQL + PostGIS en una red Docker propia del build, espera a que
// acepte conexiones TCP y entrega al bloque los argumentos para unir el
// contenedor de Node a esa red. El contenedor y la red se eliminan al terminar,
// aunque las pruebas fallen.
void conPostgis(Closure cuerpo) {
  registrarFallo {
    String red = "vintra-ci-${env.BUILD_TAG}".replaceAll('[^A-Za-z0-9_.-]', '-').toLowerCase()
    sh "docker network create ${red}"
    try {
      String argsPostgis = "--network ${red} --network-alias ${env.DB_HOST} " +
        '-e POSTGRES_DB -e POSTGRES_USER -e POSTGRES_PASSWORD'
      docker.image(env.POSTGIS_IMAGE).withRun(argsPostgis) { contenedor ->
        // Comprueba por TCP: durante la inicialización el servidor temporal
        // solo escucha por socket local, así que esto espera al definitivo.
        timeout(time: 2, unit: 'MINUTES') {
          waitUntil(initialRecurrencePeriod: 2000, quiet: true) {
            sh(script: "docker exec ${contenedor.id} pg_isready -h 127.0.0.1 -p 5432 " +
              '-U "$POSTGRES_USER" -d "$POSTGRES_DB"', returnStatus: true) == 0
          }
        }
        cuerpo("--network ${red}")
      }
    } finally {
      sh "docker network rm ${red} || true"
    }
  }
}

// Construye la imagen de un servicio con su Dockerfile (contexto: la carpeta
// del servicio, igual que docker-compose.yml) y la etiqueta con el SHA del
// commit, que identifica su origen. Las etiquetas OCI repiten el commit y el
// repositorio dentro de la imagen. Usa BuildKit (docker buildx), que el
// Dockerfile de database necesita para COPY --chmod; si falta, la etapa falla
// con el mensaje de Docker. Los build args no deben llevar secretos: quedan en
// el log y en el historial de la imagen.
void construirImagen(String servicio, Map<String, String> buildArgs) {
  registrarFallo {
    if (!env.GIT_COMMIT) {
      error 'No se conoce el commit del build; no se puede etiquetar la imagen.'
    }
    String imagen = "${env.IMAGE_PREFIX}-${servicio}:${env.GIT_COMMIT}"
    String args = buildArgs.collect { nombre, valor -> "--build-arg ${nombre}=${valor}" }.join(' ')
    // Se registra antes de construir para que cleanup la borre aunque falle a medias.
    env.IMAGENES_CONSTRUIDAS = "${env.IMAGENES_CONSTRUIDAS ?: ''} ${imagen}".trim()
    sh """
      docker buildx build --load \\
        --file ${servicio}/Dockerfile \\
        --tag ${imagen} \\
        --label org.opencontainers.image.revision=${env.GIT_COMMIT} \\
        --label org.opencontainers.image.source=https://github.com/Univalle-P-I/VINTRA \\
        --label org.opencontainers.image.title=${env.IMAGE_PREFIX}-${servicio} \\
        ${args} \\
        ${servicio}
    """
    sh "docker image inspect --format 'Imagen ${imagen}: {{.Id}}' ${imagen}"
  }
}

// Pide a la VPS que despliegue el commit del build en el entorno indicado. La
// clave SSH se enlaza solo dentro de este bloque y nunca se imprime. Del lado
// de la VPS, el comando forzado de la clave valida el entorno y el commit, y
// solo despliega si sigue siendo la punta de la rama. Si los contenedores no
// arrancan, devuelve error y el build queda en rojo.
void desplegar(String entorno) {
  registrarFallo {
    if (!env.GIT_COMMIT) {
      error 'No se conoce el commit del build; no se puede desplegar.'
    }
    echo "Despliegue de ${env.GIT_COMMIT} en ${entorno}."
    withCredentials([sshUserPrivateKey(credentialsId: env.DEPLOY_CREDENTIALS_ID,
        keyFileVariable: 'DEPLOY_KEY', usernameVariable: 'DEPLOY_USER')]) {
      withEnv(["DEPLOY_ENTORNO=${entorno}"]) {
        sh '''
          ssh -i "$DEPLOY_KEY" -o BatchMode=yes -o StrictHostKeyChecking=yes \
            -o ConnectTimeout=15 "$DEPLOY_USER@$DEPLOY_HOST" \
            "desplegar $DEPLOY_ENTORNO $GIT_COMMIT"
        '''
      }
    }
  }
}

// Si el bloque falla, guarda el nombre de la etapa para el mensaje final.
void registrarFallo(Closure cuerpo) {
  try {
    cuerpo()
  } catch (err) {
    if (!env.ETAPA_FALLIDA) {
      env.ETAPA_FALLIDA = env.STAGE_NAME
    }
    throw err
  }
}
