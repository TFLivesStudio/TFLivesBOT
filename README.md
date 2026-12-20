# 💙 Nori v3.0 — Go Edition (`TFLivesBOT`)

Mascota oficial y bot multifuncional de **TFLives**, reescrito en **Go puro** para ofrecer la máxima eficiencia en servidores con poca memoria (**~12–25 MB de RAM en reposo** frente a ~50 MB en Node.js), sin librerías nativas (`CGO_ENABLED=0`), con **Dashboard web embebido** y **100% compatible con tu `.env` y base de datos PostgreSQL de la v2**.

> **¿Prefieres la versión Node.js/TypeScript v2?** Sigue intacta en la rama `main`. Esta rama (`v3-go`) contiene la edición Go.

---

## ✨ ¿Qué incluye Nori v3 Go?

- **Identidad consistente (`#509efc`):** Bilingüe automático ES/EN, humor ligero ante coqueteos y rechazo estricto ante temas graves/ilegales (con alerta a logs).
- **Motor de asistencia offline (35+ temas + skills):** Respuestas modulares desde PostgreSQL, calculadora matemática segura, hora UTC, estadísticas del servidor, moneda, dados, selector, bola 8, piedra/papel/tijera, coincidencia difusa (anti-typos) y contexto personalizado por canal.
- **Moderación y Automod:** `kick`, `ban` y `softban` **solo** permitidos para cuentas comprometidas (`cuenta_comprometida = true`) con motivo obligatorio. Automod con enlaces, invitaciones, whitelist (ej. `modrinth.com`), spam, menciones masivas y palabras prohibidas.
- **Sistema de Tickets:** Panel único con 5 categorías, modals cortos, máx. **3 abiertos por usuario**, rol configurable `@tickets`, botones `Reclamar`, `Añadir usuario`, `Quitar usuario`, `Cerrar`, `Reabrir` y `Eliminar canal` (**sin botón de renombrar**), primera atención automática de Nori y transcripción **HTML autocontenida** enviada únicamente a `tickets logs` + copia silenciosa por DM.
- **Doble sistema de Logs:** `logs` (general) y `tickets logs` (exclusivo de tickets).
- **Niveles, XP y Top 10:** Cooldown configurable, `/rank` (`/nivel`), roles por hitos conservables (10, 30, 50...) y `/leaderboard` (`/top`) estricto Top 10 con desempate determinístico.
- **Reglas oficiales (siempre activo, solo manual):** Publica tus reglas Markdown en embeds `#509efc` únicamente cuando tú pulses publicar o uses `/rules publish`.
- **Tarjetas PNG personalizadas (Bienvenidas siempre activo + Server Boost):** Renderizado puro en Go (fuentes embebidas, sin depender de fuentes del sistema). Editor visual arrastrable en el Dashboard.
- **Join-to-Create (voz temporal):** Límite por defecto **5 personas**, con panel interactivo de botones/modales/selectores dentro del chat de la sala.
- **Módulos desactivados por defecto:** `autoroles`, `tempRoles`, `music`, `streamAlerts`, `gameServerStatus` y `minigames` (actívables desde el Dashboard).
- **Dashboard Web embebido en `PORT`:** OAuth2 de Discord, estado en tiempo real, editor visual de tarjetas, simulador de Nori, gestión de whitelist y `/health` para keep-alive.

---

## ⚙️ Variables de entorno (`.env`)

Usa exactamente el **mismo archivo `.env`** que ya tienes en la v2. Si empiezas desde cero, copia `.env.example` a `.env`:

| Variable | Descripción | Ejemplo |
|---|---|---|
| `DISCORD_TOKEN` | Token del bot en Discord Developer Portal | `MTIz...` |
| `DISCORD_CLIENT_ID` | Application ID / Client ID | `123456789012345678` |
| `DISCORD_CLIENT_SECRET` | Client Secret (OAuth2) | `abcdef...` |
| `DISCORD_GUILD_ID` | ID de tu servidor de Discord | `123456789012345678` |
| `DATABASE_URL` | URL de PostgreSQL | `postgresql://user:pass@host:5432/db` |
| `PORT` | Puerto HTTP del Dashboard y `/health` | `3000` |
| `DASHBOARD_URL` | URL pública de tu Dashboard (sin `/` final) | `https://nori.tflives.com` |
| `SESSION_SECRET` | Clave secreta aleatoria (mín. 16 chars) | `cambia-esto-por-una-clave-larga` |
| `DB_POOL_MAX` | Máximo de conexiones simultáneas (1–25) | `5` |
| `LOG_LEVEL` | `debug`, `info`, `warn`, `error` | `info` |
| `DEFAULT_LANGUAGE` | `es` o `en` | `es` |
| `AI_PROVIDER_ENABLED` | Opcional, desactivado por defecto | `false` |

### Redirect URI en Discord Developer Portal
En **OAuth2 → Redirects**, agrega exactamente:
```text
https://nori.tflives.com/auth/callback
```
*(Si lo pruebas localmente en tu PC, agrega `http://localhost:3000/auth/callback` y usa `DASHBOARD_URL=http://localhost:3000`.)*

---

## 🚀 Cómo iniciar en Bot-Hosting (Go)

1. Crea o cambia tu servidor a un huevo/entorno de **Go**.
2. Apunta el repositorio a la rama `v3-go`.
3. Asegúrate de tener tu `.env` configurado (o las variables en el panel).
4. En **Startup Command**, usa:
```bash
cd /home/container && CGO_ENABLED=0 go build -ldflags="-s -w" -o nori ./cmd/nori && exec ./nori
```
*(Las migraciones de PostgreSQL se aplican automáticamente al iniciar, usando la misma tabla `_nori_migrations` que Node.js v2.)*

---

## 💻 Cómo probar en Windows 10

Con **Go 1.26+** instalado *(Go 1.21+ descarga automáticamente el toolchain necesario)*:

```powershell
git clone -b v3-go https://github.com/TFLivesStudio/TFLivesBOT.git nori-go
cd nori-go
copy .env.example .env
# Edita .env con tus datos
go run ./cmd/nori
```

O compilar un ejecutable `.exe` único:

```powershell
go build -ldflags="-s -w" -o nori.exe ./cmd/nori
.\nori.exe
```

---

## 🐳 Docker

```bash
docker build -t nori-go .
docker run --env-file .env -p 3000:3000 nori-go
```

---

## 🧪 Comandos de desarrollo

```bash
make vet         # Revisión estática
make test        # Tests unitarios + detector de race conditions
make build       # Compila bin/nori y bin/migrate
make build-linux # Compila binarios estáticos Linux amd64 (CGO_ENABLED=0)
make migrate     # Ejecuta solo migraciones PostgreSQL
```
