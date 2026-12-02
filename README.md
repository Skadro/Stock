# 📸 Stock

**Your own private photo and video gallery, hosted by you.**

Stock is a small web app that lets you upload your pictures and videos, keep them organized in folders, and share links to them. There's no cloud service and no subscription: everything lives on your own computer or server.

---

## 💪 What can Stock do?

### Your personal gallery
- **Upload pictures and videos**: select up to 500 files at once.
- **Upload a ZIP to bring a whole folder**: Stock unpacks it into a folder with the same name and keeps the subfolders. Only pictures and videos are unpacked; anything else inside the ZIP is ignored.
- **Browse easily**: folders are shown first, then files, sorted naturally (so `photo2` comes before `photo10`). Big galleries are split into pages (30 items per page by default).
- **Filter what you see**: add `?filter=image`, `?filter=video` or `?filter=directory` to a gallery's web address to show just pictures, just videos or just folders.
- **View and delete**: every file has its own page with a full-size view. If it's yours, there's a delete button.

**Supported formats**

| Type | Formats |
|------|---------|
| Pictures | APNG, AVIF, BMP, GIF, ICO, JPE, JPEG, JPG, PNG, WebP |
| Videos | MP4, WebM |

> If you upload a file with the same name as one that already exists in that folder, the new one is skipped, so nothing gets overwritten by accident.

### Accounts and profiles
- **Sign up and log in** with a username, email and password. Usernames can be 3 to 32 characters long and use letters, numbers, `_` and `-`.
- **Stay signed in** for up to 28 days.
- **Profile page** with an avatar, display name, bio and a small preview of the gallery.
- **Edit your profile** at any time: email, password, display name, bio and avatar. The avatar is set by pasting a link to an image (`http://` or `https://`).
- **Look around**: signed-in members can visit each other's profiles and galleries.

### Sharing
- **Share a link to any file.** Sites and chat apps that support *oEmbed* can show a nice preview of your picture or video.
- **Direct file links expire.** The raw link to a file stops working after a while (24 hours by default), so old links don't stay open forever.
- **Hidden from search engines.** Stock asks search engines not to index it.

### Easy to run & customize
- Open or close **sign-ups** whenever you like.
- Change settings **while the server is running** with simple typed commands.
- Optional **HTTPS** support.

---

## 👁️ Who can see what?

| | Needs an account? |
|---|---|
| Profiles and folder listings | Yes, you must be signed in |
| Uploading, editing your profile, deleting files | Yes, and only for **your own** content |
| Opening a link to a specific picture or video | **No.** Anyone with the link can view it (this is what makes link previews work) |

Because any signed-in member can browse other members' galleries, Stock works best for **you, your family, friends or a small trusted group**.

---

## 🚀 Getting started

### What you need
- **[Node.js](https://nodejs.org/)** version **24.12.0 or newer**
- A **MySQL** database server (MariaDB works too) with an **empty database** and a user that can use it
- **Git** (optional, you can also download the project as a ZIP from GitHub)

### Quick version

```bash
git clone https://github.com/Skadro/Stock.git
cd Stock
npm install
```

Then:

1. Make a copy of **`.env_template`** and name it **`.env`**
2. Make a copy of **`config.json_template`** and name it **`config.json`**
3. Fill in both files (details below)
4. Start the app: `npm start`
5. Open your browser at the address you chose (by default `http://localhost`), create an account and start uploading!

You can also start it with the included launchers: **`start.bat`** (Windows) or **`start.sh`** (Mac/Linux).

> The first time it starts, Stock creates the database tables it needs by itself. You only need to provide an empty database.

---

### Step 1: Fill in the `.env` file

This file holds your private settings. **Never share it or upload it anywhere.** (It's already excluded from Git.)

| Setting | What it means |
|---------|---------------|
| `NODE_ENV` | `"production"` for normal use, or `"development"` to print detailed information about every request in the console. |
| `TLS_CERT` and `TLS_KEY` | *Optional.* Paths to your HTTPS certificate and key files. Remove the `#` at the start of both lines to turn on HTTPS. |
| `SESSION_SECRET` | A long, random piece of text that keeps logins secure. |
| `DB_HOST`, `DB_PORT` | Where your MySQL server is (e.g. `localhost` and `3306`). |
| `DB_USER`, `DB_PASSWORD`, `DB_DATABASE` | Your database login and database name. **Every database field must be filled in!** |
| `DB_CONNECTION_LIMIT`, `DB_MAX_IDLE`, `DB_IDLE_TIMEOUT`, `DB_KEEP_ALIVE` | Fine-tuning for the database connection. The defaults are fine for most people. |
| `MEDIA_KEY` | A secret key used to make the expiring file links. It must be **exactly 32 characters, using only `0-9` and `a-f`**. |

**Need a random `SESSION_SECRET` or `MEDIA_KEY`?** Run these in a terminal:

```bash
# SESSION_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# MEDIA_KEY (32 characters)
node -e "console.log(require('crypto').randomBytes(16).toString('hex'))"
```

### Step 2: Fill in `config.json`

This file controls how the server behaves. The defaults work for trying things out on your own computer.

| Setting | Default | What it means |
|---------|---------|---------------|
| `server.domain` | `localhost` | The address people type in their browser. **It must match exactly** (see the note below). |
| `server.port` | `80` | The port Stock listens on. If port 80 doesn't work on your system, try something like `3000`. |
| `server.rootDir` | `stock` | The folder where all uploaded files are kept. |
| `server.socketTimeout` | `300000` | How long (in milliseconds) an inactive connection may stay open. |
| `server.keepAliveTimeout` | `10000` | How long (in milliseconds) a connection is kept open between requests. |
| `server.requestTimeout` | `30000` | The most time (in milliseconds) a visitor has to send a complete request. **Raise this if big uploads fail.** |
| `server.headersTimeout` | `10000` | The most time (in milliseconds) a visitor has to send the request headers. |
| `server.signatureExpiry` | `86400` | How long (in **seconds**) direct file links keep working. `86400` is 24 hours. |
| `filesPerPage` | `30` | How many items are shown per page in a gallery. |
| `signupAllowed` | `true` | Set to `false` to stop new people from creating accounts. |
| `viewsFiles` | *(a list)* | The files from the `views` folder that the website is allowed to hand out to browsers. If you add your own styles or scripts, add their names here too. |

> **Important:** Stock only answers when the address in the browser matches `server.domain`, plus the port if it isn't 80 (or 443 for HTTPS). With port `3000` you must visit `http://localhost:3000`. Visiting by IP address or any other name will show a blank "not found" page. If you run Stock behind a reverse proxy, make sure it passes along the original `Host` header.

---

## ⌨️ Controlling Stock while it runs

Once Stock is running, you'll see a `Command:` prompt in the terminal. Type a command and press Enter. Changes are saved to `config.json` automatically.

| Command | Shortcuts | What it does |
|---------|-----------|--------------|
| `change_signup_allowed true` / `false` | `signup` | Opens or closes account creation. |
| `change_files_per_page 50` | `pages` | Changes how many items appear per page. |
| `change_signature_expiry 3600` | `expiry`, `signature` | Changes how long (in seconds) direct file links work. |
| `change_domain example.com` | `domain` | Changes the domain name. Restart afterwards. |
| `change_port 3000` | `port` | Changes the port. Restart afterwards. |
| `change_dir uploads` | `dir`, `root` | Changes the folder where files are stored. Restart afterwards. |
| `change_request_timeout 60000` | `request` | Changes the request timeout (milliseconds). |
| `change_socket_timeout 300000` | `socket` | Changes the socket timeout (milliseconds). |
| `change_keep-alive_timeout 10000` | `keepalive` | Changes the keep-alive timeout (milliseconds). |
| `change_headers_timeout 10000` | `headers` | Changes the headers timeout (milliseconds). |
| `get_connections` | `connections` | Shows how many connections are open right now. |
| `reload_config` | `reload`, `config`, `cfg` | Re-reads `config.json` after you've edited it by hand. |
| `restart_server` | `restart`, `start` | Restarts the web server. |
| `shutdown` | `stop` | Stops Stock completely. |

---

## 📦 Where is everything stored?

- **Your uploads:** `<rootDir>/<username>/stock/` (for example `stock/alice/stock/`)
- **Picture and video sizes:** `<rootDir>/<username>/dimensions.db`, a small helper file that Stock creates and fills in by itself
- **Accounts and logins:** in your MySQL database

**To back up Stock**, copy your `rootDir` folder and make a backup of the database. Also keep a safe copy of your `.env` and `config.json`.

---

## 🤝 Help & Feedback

Found a bug or have an idea? [Open an issue on GitHub](https://github.com/Skadro/Stock/issues).

## 📄 License

Stock is released under the [MIT License](LICENSE).
