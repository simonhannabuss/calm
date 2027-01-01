# Calm

A quiet meditation timer: set a time, sit, and let a blurred natural scene, soft background sound and bells hold the space. Desktop first, phone later.

- **Live at:** https://calm.simonhannabuss.co.uk
- **Designs:** Figma, *Meditation*, page **Directions**, section **Phase 4** (all screens to date)
- **Status:** version 0.1, the core timer from Phase 4 (no sign-in yet).

## How it's hosted

Calm lives on the same EuroVPS server as Simon's Tools, on its own subdomain:

- **The website folder** (what visitors see) is the subdomain's document root. On this server cPanel puts it inside `public_html`: `/home/CPANELUSER/public_html/calm.simonhannabuss.co.uk`. cPanel creates it when you add the subdomain.
- **The code** is cloned to `/opt/calm`, outside the website folder, just like Tools in `/opt/tools`.
- **`update.sh`** gets the latest code from GitHub, builds the app and copies the result (`dist/`) into the website folder. If the server has no Node.js, it builds inside a temporary Podman container, the same way Tools is built.

This repository is **public**. Never commit passwords, keys or server settings. `.env` is ignored by git for that reason, and it's the only place server settings go.

## Put it on the server (first time)

### 1. Create the subdomain (cPanel)

1. Log in to **cPanel** for the account that owns simonhannabuss.co.uk. (From WHM: *List Accounts* → the cPanel icon next to the account.)
2. Go to **Domains** → **Create A New Domain**.
3. Domain: `calm.simonhannabuss.co.uk` (if cPanel suggests something longer, choose **Just Use "calm.simonhannabuss.co.uk"**). **Untick** "Share document root" so it gets its own folder. Leave the suggested document root (`/public_html/calm.simonhannabuss.co.uk`).
4. Click **Submit**.

*Older cPanel versions call this* Domains → **Subdomains** *instead: enter `calm`, choose `simonhannabuss.co.uk`, keep the suggested document root.*

### 2. Check the DNS

- If the domain's DNS is managed on this server (cPanel → **Zone Editor** lists simonhannabuss.co.uk with records), cPanel has already added `calm`. Nothing to do.
- If the DNS is managed somewhere else (for example your domain registrar or Cloudflare), add an **A record** there: name `calm`, value = the server's IP address (the same one `simonhannabuss.co.uk` points to).

Check it with: `dig +short calm.simonhannabuss.co.uk` (it should print the server's IP). New records can take a few minutes to an hour.

### 3. Turn on HTTPS

cPanel → **SSL/TLS Status** → tick `calm.simonhannabuss.co.uk` → **Run AutoSSL**. Once the DNS works, this takes a minute or two.

### 4. Download the code and publish (WHM → Terminal, as root)

```bash
git clone https://github.com/simonhannabuss/calm.git /opt/calm
cd /opt/calm
cp .env.example .env
nano .env        # set DOCROOT to the subdomain's folder from step 1
chmod +x update.sh
./update.sh
```

Open **https://calm.simonhannabuss.co.uk**: you should see the welcome screen.

> **Finding the folder for DOCROOT:** `ls -d /home/*/public_html/calm.simonhannabuss.co.uk` prints it.

## Everyday commands (WHM Terminal; copy one line)

| To… | Run |
|---|---|
| Update the live site to the latest code | `/opt/calm/update.sh` |
| Edit settings | `nano /opt/calm/.env` |

## Working on the code yourself (optional)

You don't need this to run the site, only to edit files on your own computer.

```bash
git clone https://github.com/simonhannabuss/calm.git
cd calm
npm install
npm run dev          # opens on http://localhost:5173
# edit, then:
git add -A && git commit -m "What changed" && git push
```

Then run `/opt/calm/update.sh` on the server.

## What's in version 0.1

| Area | Status |
|---|---|
| First-visit welcome (4.7a), shown once, with Skip to timer | ✅ |
| Setting the time: hours, minutes and seconds; scroll, drag or arrow keys on the numbers; quick timers 5 min to 1 hour | ✅ |
| Eye button (or H) hides the numbers during a session, leaving only the progress line | ✅ |
| Session running with pause button, progress line and interval bell marks; paused; session complete | ✅ |
| Settings top sheet (4.6), drops from the top: scenes, background sound with volume, start/end bells with preview, interval bells at set times | ✅ |
| Controls and cursor fade out after 3 seconds during a session; screen kept awake | ✅ |
| Keyboard: Enter begin, Space pause/resume, Esc end (asks after 1 minute), S settings | ✅ |
| Settings saved on this device; works without an account | ✅ |
| Smaller screens: the sheet stacks its sections and scrolls | ✅ |
| Sounds and bells are generated in the browser (placeholders until real recordings are added) | ⏳ |
| Ocean, Meadow and Lake at dusk scenes are colour gradients until real blurred footage is chosen | ⏳ |
| Sign-in | ⏳ not connected (see below) |

## How it's laid out

```
index.html          the page
src/main.ts         screens, timer and controls
src/settings.ts     the options and saving them on the device
src/audio.ts        bells and background sounds (Web Audio)
src/auth.ts         sign-in, switched off until a provider is chosen
src/styles.css      the look (Phase 4)
src/assets/         scene photos
public/             files copied as they are (favicon)
```

## Sign-in (not decided)

- Calm works fully without an account. Settings are saved on the device.
- Sign-in may later be shared with **Saorsa** (saorsa.space, PocketBase), or Calm may get its own. It will **not** be shared with Simon's Tools, which is a private admin area.
- Saorsa is on a different domain, so sharing would mean signing in through one service that both use (single sign-on), not a shared cookie.
- `src/auth.ts` is where the provider goes. The Sign in button and the sign-in screens from Phase 4 only appear once it's switched on.

## Adding real sounds later

Put loops in `public/sounds/` (for example `ocean.mp3`) and change `playBackground` in `src/audio.ts` to play them. The bells can be swapped the same way in `ringBell`.
