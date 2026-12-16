# Calm

A quiet meditation timer: set a time, sit, and let a blurred natural scene, soft background sound and bells hold the space. Desktop first, phone later.

- **Live at:** https://calm.simonhannabuss.co.uk (a holding page until the app is built)
- **Designs:** Figma, *Meditation*, page **Directions**, section **Phase 4** (all screens to date)
- **Status:** setup only. The app hasn't been built yet.

## How it's hosted

Calm lives on the same EuroVPS server as Simon's Tools, on its own subdomain:

- **The website folder** (what visitors see) is the subdomain's document root. On this server cPanel puts it inside `public_html`: `/home/CPANELUSER/public_html/calm.simonhannabuss.co.uk`. cPanel creates it when you add the subdomain.
- **The code** is cloned to `/opt/calm`, outside the website folder, just like Tools in `/opt/tools`.
- **`update.sh`** gets the latest code from GitHub and copies the website files (the `public/` folder for now) into the website folder.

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

Open **https://calm.simonhannabuss.co.uk**: you should see the holding page.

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
# edit, then:
git add -A && git commit -m "What changed" && git push
```

Then run `/opt/calm/update.sh` on the server.

## Later

- **The app:** the session screens (setting the time, running, paused, complete), settings, and first-visit welcome from Phase 4. When there's a build step, `update.sh` will build the site in a container first (the same way Tools is built) and publish the result.
- **Sign-in (undecided):** possibly one account shared with Tools and Saorsa. Calm will work without an account either way, with settings saved on the device. See *Shared sign-in* below.

### Shared sign-in (notes, not decided)

- Tools (simonhannabuss.co.uk/tools) and Calm (calm.simonhannabuss.co.uk) are on the same parent domain, so they *could* share one sign-in cookie.
- Saorsa is on a different domain (saorsa.space, PocketBase). Sharing with it needs one service that all three sign in through (single sign-on), rather than a shared cookie.
- Nothing in this setup has to change to allow either option later.
