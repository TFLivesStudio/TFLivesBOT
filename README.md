# Nori (TFLivesBOT) 💙

**Nori** es la mascota oficial de **TFLives**: un bot de Discord modular, bilingüe automático (**ES/EN**), optimizado para funcionar con solo **256 MB de RAM / 25% CPU** (ideal para **Bot-Hosting Free 24/7**) y fácil de migrar a cualquier VPS, Docker o Railway.

Esta guía está escrita **paso a paso para personas que no son programadoras**.

---

## ¿Qué incluye Nori?

| Módulo | Estado por defecto | Qué hace |
|---|---|---|
| **Moderación** | ✅ Activado | `/warn`, `/warnings`, `/timeout`, `/purge` con razón obligatoria y escalado automático. **`/kick`, `/ban` y `/softban` SOLO funcionan si confirmas que es una cuenta comprometida.** |
| **Automoderación** | ✅ Activado | Bloquea invitaciones de Discord, enlaces no permitidos (con whitelist editable ej. `modrinth.com`), spam, menciones masivas y palabras prohibidas. Detecta spam multi-canal de cuentas hackeadas. |
| **Sistema de Tickets** | ✅ Activado | Panel único con **5 categorías**, formularios cortos (`Modal`), máximo **3 tickets abiertos por usuario**, primera atención automática de Nori, mención al rol `@tickets` configurado, botones (`Reclamar`, `Añadir usuario`, `Quitar usuario`, `Cerrar`, `Reabrir` — **sin botón de renombrar**) y **transcripción HTML** fiel a Discord enviada a **`tickets logs`** y por DM. |
| **Doble Sistema de Logs** | ✅ Activado | Canal **`logs`** (general: moderación, automod, mensajes, miembros, roles, canales y voz) y canal **`tickets logs`** (exclusivo de tickets). |
| **Niveles, XP y Top 10** | ✅ Activado | XP por escribir (con cooldown anti-spam), `/rank` (`/nivel`), `/leaderboard` (`/top`) estrictamente **Top 10 sin puestos repetidos** y roles automáticos por metas (ej. 10, 30, 50). |
| **Server Boost** | ✅ Activado | Mensaje o embed de agradecimiento editable desde el Dashboard. |
| **Join-to-Create (Voz)** | ✅ Activado | Salas de voz temporales automáticas que se borran cuando quedan vacías (`/voice`). |
| **Motor de Asistencia** | ✅ Activado | Responde en español o inglés automáticamente usando respuestas modulares en PostgreSQL + contexto por canal. Rechaza de inmediato temas graves/ilegales y responde con humor ligero a bromas o coqueteos. |
| **Autoroles** | ⏸️ Desactivado | Listo para activar desde el Dashboard (`/autorole`). |
| **Roles Temporales** | ⏸️ Desactivado | Listo para activar desde el Dashboard (`/temprole`). |
| **Música** | ⏸️ Desactivado | Listo para activar cuando tengas más RAM (`/play`, `/skip`, `/queue`, etc.). |
| **Alertas de Streams / Servidores / Minijuegos** | ⏸️ Desactivado | Estructura modular lista para conectar a futuro. |

Color oficial de todos los embeds de Nori: **`#509efc`**.

---

## Paso 1: Crear el bot en Discord Developer Portal

1. Entra a [Discord Developer Portal](https://discord.com/developers/applications) e inicia sesión.
2. Pulsa **New Application**, ponle el nombre **Nori** y acepta los términos.
3. En el menú izquierdo, ve a **General Information** y copia el **Application ID**. Ese será tu `DISCORD_CLIENT_ID`.
4. Ve a **Bot**:
   - Pulsa **Reset Token**, confirma y copia el token secreto. Ese será tu `DISCORD_TOKEN`. *(No lo compartas con nadie).*
   - Baja hasta **Privileged Gateway Intents** y **activa estas 2 opciones**:
     - ✅ **Server Members Intent**
     - ✅ **Message Content Intent**
   - Pulsa **Save Changes**.
5. Ve a **OAuth2**:
   - Copia el **Client Secret** (o pulsa *Reset Secret* si no aparece). Ese será tu `DISCORD_CLIENT_SECRET`.
   - En **Redirects**, pulsa **Add Redirect** y escribe:
     ```text
     https://TU-URL-DEL-DASHBOARD/auth/callback
     ```
     *(Ejemplo en local: `http://localhost:3000/auth/callback` — sin doble barra).*
   - Pulsa **Save Changes**.
6. Para **invitar al bot a tu servidor**, ve a **OAuth2 → URL Generator**:
   - Marca `bot` y `applications.commands`.
   - En **Bot Permissions**, marca **Administrator** (o los permisos de gestionar canales, roles, mensajes, moderar miembros y mover usuarios en voz).
   - Abre el enlace generado y añádelo a tu servidor.

---

## Paso 2: Obtener el ID de tu servidor (`DISCORD_GUILD_ID`)

1. En Discord (PC o web), abre **Ajustes de usuario → Avanzado** y activa **Modo desarrollador**.
2. Haz **clic derecho sobre el icono de tu servidor** y pulsa **Copiar ID del servidor**.
3. Ese número es tu `DISCORD_GUILD_ID`.

---

## Paso 3: Crear una base de datos PostgreSQL gratuita

Nori guarda todas sus configuraciones, tickets, niveles y respuestas en **PostgreSQL**. Las tablas se crean **automáticamente** al encender el bot.

Opciones gratuitas recomendadas:
- **[Neon.tech](https://neon.tech/)** *(muy fácil y sin tarjeta)*
- **[Supabase](https://supabase.com/)**
- **[Railway](https://railway.app/)**

Al crear el proyecto, busca la cadena llamada **Connection String** o **`DATABASE_URL`**. Se verá algo así:

```text
postgresql://usuario:contraseña@host.neon.tech/neondb?sslmode=require
```

---

## Paso 4: Configurar el archivo `.env`

1. Haz una copia del archivo **`.env.example`** y renómbrala exactamente a **`.env`**.
2. Rellena cada línea con tus datos:

| Variable | Qué poner |
|---|---|
| `DISCORD_TOKEN` | Token secreto del Paso 1. |
| `DISCORD_CLIENT_ID` | Application ID del Paso 1. |
| `DISCORD_CLIENT_SECRET` | Client Secret de OAuth2 del Paso 1. |
| `DISCORD_GUILD_ID` | ID de tu servidor del Paso 2. |
| `DATABASE_URL` | Enlace de PostgreSQL del Paso 3. |
| `DB_POOL_MAX` | Déjalo en `5` (ahorra memoria en hosts de 256 MB). |
| `PORT` | El puerto que te asigne tu host (en Bot-Hosting o local suele ser `3000` o el puerto asignado en *Network*). |
| `DASHBOARD_URL` | La dirección web pública del Dashboard sin `/` al final (ej. `https://nori.tu-dominio.com` o `http://ip:puerto`). |
| `SESSION_SECRET` | Una frase larga y secreta (mínimo 16 caracteres) para proteger el inicio de sesión del Dashboard. |
| `DEFAULT_LANGUAGE` | `es` (español) o `en` (inglés). Nori igualmente detecta el idioma de cada usuario automáticamente. |
| `AI_PROVIDER_ENABLED` | Déjalo en `false`. Nori no necesita ninguna API de IA externa. |

> **Consejo para `SESSION_SECRET`:** puedes inventar una cadena larga de letras y números al azar de al menos 32 caracteres, o ejecutar:
> ```bash
> node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
> ```

---

## Paso 5: Subirlo a Bot-Hosting Free 24/7 (256 MB RAM)

1. Crea un servidor **Node.js** en [Bot-Hosting](https://bot-hosting.net/).
2. Sube los archivos del repositorio (o conéctalo con GitHub). **No subas `node_modules/` ni `dist/`**.
3. Asegúrate de subir tu archivo **`.env`** con las variables completas (o introdúcelas en el panel de variables de entorno si tu host lo ofrece).
4. En **Network / Ports**, revisa el puerto asignado y pon ese mismo número en `PORT`.
5. Usa este comando de arranque (Startup):
   ```bash
   npm install && npm run build && npm start
   ```
   *(A partir del segundo reinicio, si no cambiaste código, puedes usar solo `npm start`).*
6. **Keep-Alive / Monitoreo:** Nori expone el endpoint:
   ```text
   http://TU-IP-O-DOMINIO:PORT/health
   ```
   Si todo está bien responde `{"status":"ok","bot":"Nori",...}`.

> **Nota sobre RAM (256 MB):** El script `npm start` ya incluye `--max-old-space-size=192`, límites estrictos de caché en Discord.js y los módulos pesados (como **Música**) vienen **desactivados por defecto**.

---

## Paso 6: Configuración inicial en el Dashboard

1. Abre tu `DASHBOARD_URL` en el navegador y pulsa **Iniciar sesión con Discord**.
2. Al entrar como **Dueño del servidor**, ve a **Canales y Roles** y selecciona:
   - **Rol Admin** (quién más puede entrar al Dashboard).
   - **Rol de Tickets (`@tickets`)**.
   - **Canal `logs`** (logs generales).
   - **Canal `tickets logs`** (exclusivo de tickets + transcripciones HTML).
   - **Categoría para crear Tickets**.
   - **Canal de Server Boost**.
   - **Canal generador Join-to-Create** (y su categoría opcional).
3. Pulsa **Guardar configuración**.
4. En Discord, ejecuta **`/ticket-panel`** en el canal donde quieras que aparezca el panel con las 5 categorías.
5. *(Opcional)* Desde el Dashboard también puedes:
   - Activar/desactivar cualquier módulo en vivo con un clic.
   - Añadir o quitar dominios en la **Whitelist** de Automod (`modrinth.com` ya viene añadido).
   - Configurar los **roles por metas de nivel** (ej. Nivel 10, 30, 50).
   - Personalizar el mensaje de **Server Boost**.
   - Editar las **respuestas modulares de Nori** y la **descripción/reglas por ID de canal**.

---

## Despliegue con Docker (opcional, para VPS / Railway)

Si en el futuro migras a un VPS o Railway, el proyecto incluye un `Dockerfile` listo para usar:

```bash
docker build -t nori-bot .
docker run -d --name nori --env-file .env -p 3000:3000 nori-bot
```

---

## Comandos para desarrollo y pruebas

| Comando | Para qué sirve |
|---|---|
| `npm run dev` | Ejecuta el bot en modo desarrollo con recarga automática. |
| `npm run build` | Compila TypeScript a `dist/` y copia migraciones y Dashboard. |
| `npm start` | Arranca Nori en producción con límite seguro de memoria. |
| `npm run db:migrate` | Ejecuta manualmente las migraciones de PostgreSQL (también corren solas al arrancar). |
| `npm test` | Ejecuta las pruebas automáticas unitarias. |
