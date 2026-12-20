# Nori v2.0 (TFLivesBOT) 💙

**Nori** es la mascota oficial de **TFLives**: un bot de Discord modular, bilingüe automático (**ES/EN**), súper ligero (funciona en **~50–60 MB de RAM**, ideal para **Bot-Hosting Free 24/7** con 256 MB RAM / 25% CPU) y fácil de migrar a cualquier VPS, Docker o Railway.

Esta guía está escrita **paso a paso para personas que no son programadoras**.

---

## ¿Qué incluye Nori v2?

| Módulo | Estado | Qué hace |
|---|---|---|
| **Reglas Oficiales (Manual)** | 🔒 **Siempre Activo** | Pega tus reglas en Markdown en el Dashboard, revisa la vista previa en embed `#509efc` y **publícalas solo cuando tú pulses publicar** (o `/rules publish`). **Nunca se envían solas.** Ya trae precargadas las Reglas Oficiales de TFLives. |
| **Bienvenidas (Imagen Custom)** | 🔒 **Siempre Activo** | Genera una **tarjeta PNG personalizada** para cada nuevo miembro. Elige fondo (preset, URL o archivo local), estilo de fuente y **arrastra el avatar y textos** directamente en el editor visual del Dashboard. Prueba con `/welcome-test`. |
| **Server Boost (Imagen Custom)** | ✅ Activado | Igual que las bienvenidas, pero con su **propio diseño, fondo y posiciones independientes** para agradecer cada boost. Prueba con `/boost-test`. |
| **Join-to-Create (Voz Temporal)** | ✅ Activado | Crea salas de voz temporales (límite por defecto: **5 personas**) y envía dentro del **chat de texto de la sala** un mini **dashboard con botones y formularios** para: Límite, Renombrar, Bloquear/Desbloquear, Ocultar/Mostrar, Permitir amigo, Expulsar y Transferir dueño. |
| **Sistema de Tickets** | ✅ Activado | Panel único con **5 categorías** (publicable también en 1 clic desde el Dashboard), modals cortos, máx. **3 tickets abiertos**, atajos `/ticket`, primera atención automática de Nori, mención al rol `@tickets`, botones (`Reclamar`, `Añadir`, `Quitar`, `Cerrar`, `Reabrir` — **sin renombrar**) y **transcripción HTML** fiel a Discord enviada a **`tickets logs`** y por DM. |
| **Moderación** | ✅ Activado | `/warn`, `/warnings`, `/clearwarns`, `/case`, `/timeout`, `/purge` con razón obligatoria y escalado automático. **`/kick`, `/ban` y `/softban` SOLO funcionan si confirmas que es una cuenta comprometida.** |
| **Automoderación** | ✅ Activado | Bloquea invitaciones de Discord, enlaces externos (con whitelist editable ej. `modrinth.com`), spam, menciones masivas y palabras prohibidas (`/automod status`, `/automod whitelist`, `/automod badword`). Detecta spam multi-canal de cuentas hackeadas. |
| **Doble Sistema de Logs** | ✅ Activado | Canal **`logs`** (general: moderación, automod, mensajes/adjuntos, borrado masivo, cambios de apodo/roles, canales y voz) y canal **`tickets logs`** (exclusivo de tickets). |
| **Niveles, XP y Top 10** | ✅ Activado | XP por escribir, mensajes de subida de nivel configurables, `/rank` (`/nivel`) con puesto global (`#X de Y`) y próxima meta, `/leaderboard` (`/top`) estrictamente **Top 10 sin puestos repetidos** y roles automáticos por metas (ej. 10, 30, 50). |
| **Motor de Asistencia (Sin API)** | ✅ Activado | Responde al instante en **ES/EN** con **tolerancia a erratas**, **reglas oficiales de TFLives**, **personalidad y humor**, **habilidades en vivo** (hora, miembros/boosts del server, matemáticas, dados `2d6`, moneda, bola 8, piedra/papel/tijera, selector de opciones), respuestas personalizadas en PostgreSQL y **Simulador en vivo** en el Dashboard. |
| **Autoroles / Roles Temporales / Música** | ⏸️ Desactivado | Implementados y listos para activar desde el Dashboard cuando los necesites (Música usa carga diferida para no consumir RAM mientras está apagada). |
| **Alertas / Servidores / Minijuegos** | ⏸️ Desactivado | Estructura modular lista para conectar a futuro. |

Color oficial de todos los embeds de Nori: **`#509efc`**.

---

## Dashboard Web v2

Al iniciar sesión con Discord (solo **Dueño del servidor** o rol **Admin**), tienes:
- **Estado:** Online, latencia, RAM/Heap, uptime, miembros y boosts.
- **Módulos:** Encendido/apagado en vivo (con candado visual para `Reglas` y `Bienvenidas`).
- **Canales, Roles y Join-to-Create:** Configuración dinámica de todos los IDs, límite por defecto JTC y mensajes de subida de nivel.
- **Reglas (Manual):** Editor Markdown + vista previa tipo embed + botón **Publicar en Discord**.
- **Bienvenidas y Server Boost:** **Editor visual drag-and-drop** con 3 plantillas rápidas (*Clásico Izquierda*, *Centrado Elegante*, *Banner Derecha*), 6 fuentes multiplataforma, subida de fondo local o URL, **Vista previa PNG real del servidor** y botón **Enviar prueba a Discord**.
- **Tickets:** Vista de tickets recientes + botón para publicar el panel de 5 categorías en 1 clic.
- **Automod y Mod:** Reglas de automod, whitelist de dominios, palabras prohibidas, escalado y tabla de casos recientes.
- **Niveles y Top 10:** Ajustes de XP, metas de roles y **Top 10 en vivo**.
- **Nori + Simulador:** **Simulador en vivo** para probar cómo responde Nori (con idioma y origen detectado) + buscador y editor de respuestas personalizadas.
- **Contexto por Canal:** Explica a Nori de qué trata cada canal o foro y sus reglas.

---

## Guía rápida de inicio en Bot-Hosting (Node 24)

Si Bot-Hosting te muestra el comando por defecto:
```bash
cd /home/container && if [ -f package.json ]; then npm install --no-fund --no-audit; fi && exec node ${STARTUP_FILE}
```

Cámbialo por este (compila TypeScript y arranca cuidando la RAM):
```bash
cd /home/container && if [ -f package.json ]; then npm install --no-fund --no-audit && npm run build; fi && exec node --max-old-space-size=192 dist/index.js
```

Para **Discord Developer Portal → OAuth2 → Redirects**, añade exactamente:
```text
https://TU-URL-DE-DASHBOARD/auth/callback
```
*(Ejemplo: `https://nori.tflives.com/auth/callback`, y en tu `.env`: `DASHBOARD_URL=https://nori.tflives.com` sin barra final).*

---

## Configuración desde cero (para no programadores)

1. **Discord Developer Portal:** Crea una app, copia `DISCORD_CLIENT_ID`, `DISCORD_TOKEN` (activa **Server Members Intent** y **Message Content Intent**), y en OAuth2 copia `DISCORD_CLIENT_SECRET` y agrega tu Redirect URI. Invita al bot marcando `bot` y `applications.commands`.
2. **PostgreSQL gratuito:** Crea una base de datos en [Neon.tech](https://neon.tech/), [Supabase](https://supabase.com/) o [Railway](https://railway.app/) y copia `DATABASE_URL`. Las tablas y migraciones (`0001_initial.sql` y `0002_v2_features.sql`) se aplican **automáticamente** al encender.
3. **Archivo `.env`:** Copia `.env.example` como `.env` y rellena `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_GUILD_ID`, `DATABASE_URL`, `PORT`, `DASHBOARD_URL` y `SESSION_SECRET` (mín. 16 caracteres).
4. **Endpoint `/health`:** Abre `https://TU-URL-DE-DASHBOARD/health` para comprobar que responde `{"status":"ok","bot":"Nori","version":"2.0.0",...}`.

---

## Comandos para Windows / Desarrollo local

```powershell
git clone https://github.com/TFLivesStudio/TFLivesBOT.git
cd TFLivesBOT
Copy-Item .env.example .env
npm install
npm run build
npm start
```

| Comando | Para qué sirve |
|---|---|
| `npm run dev` | Modo desarrollo con recarga automática. |
| `npm run build` | Compila TypeScript a `dist/` y copia migraciones y Dashboard. |
| `npm start` | Arranca Nori v2 en producción con límite seguro de RAM. |
| `npm run db:migrate` | Ejecuta migraciones manualmente (también corren solas al arrancar). |
| `npm test` | Ejecuta toda la suite de tests automatizados. |
