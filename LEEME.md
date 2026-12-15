# Tube2 con servidor

## Subir a Render
1. Sube esta carpeta completa a un repositorio de GitHub (server.js, package.json, render.yaml y la carpeta public).
2. En Render: New > Blueprint, elige el repositorio. Crea el servicio web y la base de datos PostgreSQL.
3. Cuando pida valores, deja BASE_URL, GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET para el paso siguiente (o rellénalos luego en Environment).

## Conectar YouTube (opcional)
1. Google Cloud Console: proyecto con "YouTube Data API v3" activada.
2. Pantalla de consentimiento: Externo, y tu correo como usuario de prueba.
3. Credenciales > ID de cliente OAuth > Aplicación web.
   URI de redirección autorizado: https://TU-SERVICIO.onrender.com/auth/google/callback
4. En Render > Environment:
   BASE_URL = https://TU-SERVICIO.onrender.com (sin barra final)
   GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET = los de Google.
5. Guarda; Render reinicia el servicio.

Si no quieres usar YouTube con Google, omite esta sección: las cuentas, favoritos, ver luego e historial funcionan igual.
