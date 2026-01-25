# Stock

Stock is a lightweight media cataloging web service that lets each user upload, process, and organize photos and videos inside a private, user-scoped gallery.

---

## Features

- **User accounts & sessions**
  - Sign up, log in, log out
  - Server-side sessions stored in **MySQL** (`express-session` + `express-mysql-session`)
  - Secure cookies (HTTP-only, strict same-site)

- **User-scoped media storage**
  - Each user gets an isolated gallery under a configurable root directory
  - Directory browsing + pagination
  - Signed URLs for protected media access (signatures)

- **Uploads**
  - Upload up to **500 files** per request
  - Per-file limit: **~2 GB**
  - Supports **ZIP** uploads for bulk importing

- **Media processing**
  - MIME/type detection
  - FFmpeg-based probing (dimensions/metadata)
  - Optional generation of helper assets (e.g., thumbnails), depending on file type

- **Web UI**
  - Pages: `/login`, `/signup`, `/profile`, `/upload`, `/stock`
  - Static assets served via an allowlist

- **Security & performance**
  - Security headers via `helmet`
  - Compression via `compression`
  - CORS enabled (with additional server-side request checks)

---

## Requirements

- **Node.js v24.13.x**
- **MySQL server** (from XAMPP, for example)
- **FFmpeg** available in your system `PATH`

---

## Installing system utilities

### 1) Node.js v24.13.x

#### Linux / macOS (recommended: nvm)
1. Install **nvm** (Node Version Manager).
2. Install and use Node 24.13.x:

```bash
nvm install 24.13.0
nvm use 24.13.0
node -v
```

> If your setup uses a different Node manager (e.g., `fnm`, `asdf`), install **24.13.x** equivalently.

#### Windows
- **Option A (recommended):** install Node 24.13.x using the official Node.js installer.
- **Option B:** use a Windows Node version manager (e.g., `fnm`) and install Node 24.13.x.

Verify:

```powershell
node -v
npm -v
```

---

### 2) MySQL

Install MySQL server using your platform tools.

#### Ubuntu / Debian
```bash
sudo apt update
sudo apt install mysql-server
sudo systemctl enable --now mysql
```

#### Fedora
```bash
sudo dnf install mysql-server
sudo systemctl enable --now mysqld
```

#### Arch
```bash
sudo pacman -S mysql
sudo systemctl enable --now mysqld
```

#### Create a database and user
 - Open the MySQL client as an administrator and run:

```sql
CREATE DATABASE stock CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE USER 'stock_user'@'localhost' IDENTIFIED BY '<PASSWORD>';
GRANT ALL PRIVILEGES ON stock.* TO 'stock_user'@'localhost';
FLUSH PRIVILEGES;
```
- Or do the same things through a `phpMyAdmin` interface, if you installed a program like XAMPP.
---

### 3) FFmpeg

FFmpeg must be installed and discoverable in your system `PATH`.

#### Ubuntu / Debian
```bash
sudo apt update
sudo apt install ffmpeg
ffmpeg -version
```

#### Fedora
```bash
sudo dnf install ffmpeg
ffmpeg -version
```

#### Arch
```bash
sudo pacman -S ffmpeg
ffmpeg -version
```

#### macOS (Homebrew)
```bash
brew install ffmpeg
ffmpeg -version
```

#### Windows
Install FFmpeg and ensure `ffmpeg.exe` is on `PATH`, then verify:

```powershell
ffmpeg -version
```

---

## Project installation

### 1) Clone the repository
```bash
git clone https://github.com/Skadro/Stock.git
cd Stock
```

### 2) Install dependencies
```bash
npm install
```

---

## Configuration

Stock uses two configuration files:

- `.env` for sensitive/runtime environment variables
- `config.json` for server + application settings

### 1) `.env`

1. Copy the template:
   - Rename `.env_template` → `.env`
2. Fill in the values.

Notes:
- `NODE_ENV` must be exactly **production** or **development**.
- `SESSION_SECRET` is required.
- If both `TLS_CERT` and `TLS_KEY` are set, the server will start in **HTTPS** mode.
- A runtime encryption key for URL signatures is generated automatically when the server starts.

---

### 2) `config.json`

1. Copy the template:
   - Rename `config.json_template` → `config.json`
2. Adjust settings as needed.

Important:
- **`server.domain` must match the host you use in the browser.**
  - It is used for cookie scope and host validation.
  - If you access the app via `127.0.0.1` but the domain is `localhost` (or the other way around), you may get unexpected redirects or session issues.
- `signatureExpiry` is in **seconds** (e.g., `604800` = 7 days).

---

## Running the server

### Start (recommended)
```bash
npm run start
```

### Windows shortcut
You can also run:
```bat
start.bat
```

When the server starts, open:

- `http://<domain>:<port>/`

The root path (`/`) redirects to `/profile` if you are logged in, otherwise to `/login`.

---

## Basic usage

- **Sign up:** `GET /signup` (page)
- **Log in:** `GET /login` (page), `POST /login` (JSON)
- **Profile:** `GET /profile` (page)
- **Upload page:** `GET /upload` (page)
- **Gallery:** `GET /stock` (page + listing)
- **Upload files:** `POST /stock` (multipart/form-data, field name: `media`)
- **Delete:** `DELETE /stock` (text body containing the URL of the target)

---

## Media storage layout (default)

Uploaded content is stored under:

```
./<rootDir>/<username>/stock/
```

Where `<rootDir>` is `config.server.rootDir`.

---

## License

GPL-3.0
