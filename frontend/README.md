# Frontend de VINTRA

Aplicación React + Vite para la gestión de la recolección de residuos en Buenaventura. Incluye una landing pública, autenticación conectada a la API y paneles por perfil.

## Ejecución local

Desde la raíz del repositorio, crea `.env` copiando `.env.example` y configura `VITE_API_URL` para consultar el estado de la API.

```powershell
cd frontend
npm ci
npm run dev
```

Abre `http://localhost:5173`. El inicio de sesión requiere una cuenta creada en VINTRA. Para cuentas locales de prueba, consulta [Usuarios de prueba](../database/README.md#usuarios-de-prueba); los seeders de desarrollo están desactivados por defecto y deben habilitarse antes de inicializar la base local. No uses esas cuentas fuera del entorno local.

## Alcance de la demostración

- Las credenciales y los roles se validan en el backend. La interfaz oculta acciones según el rol, pero la API también aplica autorización.
- Los registros creados en los módulos se conservan en memoria mientras dure la sesión de la aplicación.
- El mapa de la landing muestra rutas ilustrativas sobre calles de OpenStreetMap. El mapa operativo queda sin capas hasta que la API entregue geometrías y posiciones.
- Para evitar la consulta a Overpass, coloca un archivo con formato de respuesta JSON de Overpass (`elements`, con `nodes` y `geometry` en sus vías) en `frontend/public/data/buenaventura-streets.json` y configura `VITE_STREETS_STATIC_URL=/data/buenaventura-streets.json` en el `.env` de la raíz. Reinicia Vite o reconstruye la imagen frontend después de cambiar la variable. Un GeoJSON no es compatible con este cargador. Sin archivo estático, la landing usa Overpass; los mapas también requieren conexión para las teselas de OpenStreetMap.
- En Gestión de rutas, las personas con permisos de administración pueden dibujar macrorrutas haciendo clic en el mapa y editar sus vértices; la edición actualiza únicamente la geometría mediante `PATCH /api/v1/macrorutas/{id}`.
- Los mapas requieren conexión para cargar teselas de OpenStreetMap; la landing consulta Overpass si no encuentra datos de calles en caché o en el archivo estático opcional.

## Validación

```powershell
npm run lint
npm test
npm run build
```
