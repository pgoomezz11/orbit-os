# Publicar ORBIT OS (guía paso a paso, en español)

Todo es gratis y no hace falta tarjeta. Tiempo aproximado: 30 minutos.
Necesitas **Node.js 20 o superior** instalado (nodejs.org → versión LTS).

## 1. Cuentas (inicia sesión con GitHub en las tres)
1. github.com → crea cuenta si no tienes.
2. supabase.com → "Start your project" → entra con GitHub.
3. vercel.com → "Sign up" → entra con GitHub.

## 2. Subir el código a GitHub
1. En GitHub: **New repository** → nombre `orbit-os` → **Public** → sin README → *Create*.
2. En la carpeta del proyecto, abre una terminal y ejecuta (cambia TU-USUARIO):
   ```bash
   git remote add origin https://github.com/TU-USUARIO/orbit-os.git
   git branch -M main
   git push -u origin main
   ```
   El historial de commits ya viene hecho: se sube tal cual.

## 3. Crear la base de datos en Supabase
1. Supabase → **New project** → nombre `orbit-os`, región **West EU (Ireland)**, crea una contraseña y **guárdala**.
2. Cuando termine: botón **Connect** (arriba) → pestaña *Connection string* → elige **Session pooler** → copia la URI.
3. En la URI, sustituye `[YOUR-PASSWORD]` por tu contraseña.
4. En la carpeta del proyecto crea el archivo `.env.local` con una sola línea:
   ```
   DATABASE_URL=la-uri-que-has-copiado
   ```
   Este archivo **nunca** se sube a GitHub (ya está en `.gitignore`).
5. Ejecuta:
   ```bash
   npm install
   npm run db:setup
   npm run validate
   ```
   Deberías ver 670 filas cargadas, 310 contactos y todas las comprobaciones en **PASS**.
6. Pruébalo en local: `npm run dev` → abre http://localhost:3000.

## 4. Publicar en Vercel
1. Vercel → **Add New… → Project** → importa el repositorio `orbit-os`.
2. Antes de pulsar Deploy, despliega **Environment Variables** y añade:
   - Name: `DATABASE_URL` · Value: la misma URI del paso 3.
3. **Deploy**. En un minuto tendrás una URL tipo `orbit-os-xxxx.vercel.app`.
4. Si ya habías desplegado antes de añadir la variable: Settings → Environment Variables → añádela → Deployments → **Redeploy**.

## 5. Comprobación final (lo que mira el profesor)
- Abre la URL **en el móvil, en una ventana privada**.
- Recorre: Customers → un cliente → Segment Studio (guardar, reabrir, exportar CSV) → Data Quality.
- Pon la URL en el README (primera línea "Live demo").

## Si algo falla
| Ves esto | Casi siempre es |
|---|---|
| Página de error "database could not be reached" en Vercel | Falta `DATABASE_URL` en Vercel o no has hecho Redeploy |
| `password authentication failed` | La contraseña en la URI no es la correcta |
| `ENOTFOUND` / timeout | Has copiado la conexión *Direct* en vez de **Session pooler** |
