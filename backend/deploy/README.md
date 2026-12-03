# EC2 HTTPS reverse proxy runbook

This runbook prepares the existing Express service for HTTPS through Nginx. It does not change DNS, EC2 security groups, or a running process. Do not copy placeholder domains as-is. The repository does not identify the EC2 Linux distribution, app directory, public IP allocation, or active process manager; inspect those on the instance before applying the steps.

## What inspection found

- Express entry point: `backend/src/server.ts`; it loads `dotenv/config` and starts the built `backend/dist/server.js`.
- Build/start: `npm run build` and `npm start` (`node dist/server.js`).
- Listener: port `PORT` or 5000, host `HOST` or `0.0.0.0`. `HOST` is now configurable without changing the current default. On EC2, use `HOST=127.0.0.1` after Nginx proxies all retained routes and mobile clients have moved to HTTPS.
- Health routes: `GET /api/health` checks the process; `GET /api/health/ready` checks PostgreSQL connectivity too.
- Uploads: memory media accepts up to 25 MiB and profile images up to 5 MiB. Nginx is set to 30 MiB.
- No PM2, systemd unit, or other process-manager configuration is present in this repository. This does not tell us what is currently running on EC2.
- CORS is an exact origin allowlist from `CORS_ORIGINS`. The Vercel production origin in `backend/.env.example` is `https://smriti-care-pi.vercel.app`. Requests without an `Origin` header (including native clients) continue through Express without CORS response headers; browser origins not in the list receive no CORS permission.

The actual `backend/.env` was not read. Keep its database, JWT, AWS, and AI values private. Preserve its existing values when adding `HOST` and `CORS_ORIGINS`.

## Before connecting to EC2

In AWS Console, open **EC2 → Instances → your instance → Security → attached security group → Inbound rules → Edit inbound rules**. Inspect every security group attached to the instance; their permissions combine.

| Port | Protocol | Source | Timing |
| --- | --- | --- | --- |
| 22 | TCP/SSH | Your current public IP `/32` | Keep for administration |
| 80 | TCP/HTTP | `0.0.0.0/0` | Add before Certbot HTTP-01 validation |
| 443 | TCP/HTTPS | `0.0.0.0/0` | Add for public HTTPS API clients |
| 5000 | TCP | No public source | Remove after the new HTTPS health endpoint passes through Nginx |

If IPv6 is enabled and the DNS hostname has an AAAA record, also allow ports 80 and 443 from `::/0`. Do not allow SSH from `0.0.0.0/0` or `::/0`.

1. Use a domain you control. The Vercel-assigned `*.vercel.app` URL is not a DNS zone you control, so you cannot create `api.<that-host>` for this EC2 instance. For a domain such as `YOUR_DOMAIN.com`, create an **A** record named `api` pointing to the EC2 Elastic IP. Use an Elastic IP or another stable address; do not use an ephemeral public IP. Do not add an AAAA record unless this EC2/VPC/security group is configured for IPv6.
2. Wait for DNS propagation, then verify from your computer and from EC2 with `nslookup api.YOUR_DOMAIN.com` or `dig +short api.YOUR_DOMAIN.com A`. The answer must be the instance's public Elastic IP before requesting a certificate.
3. In the EC2 console, inspect all security groups attached to the instance. Add ports 80 and 443 before the certificate request. Remove every public port-5000 rule once the HTTPS health endpoint passes through Nginx. Preserve the existing raw-IP HTTP route on port 80 until mobile users have updated. Restrict port 22 to your current public IP `/32`.
4. SSH into EC2 and inspect the operating system and existing listener/process manager without printing environment variables:

   ```sh
   cat /etc/os-release
   sudo ss -ltnp | grep -E ':(80|443|5000)'
   ps -eo pid,ppid,args | grep '[n]ode.*dist/server.js'
   if command -v pm2 >/dev/null 2>&1; then pm2 list; fi
   sudo systemctl list-units --type=service --all | grep -Ei 'smriti|node|pm2' || true
   curl --fail --show-error http://127.0.0.1:5000/api/health
   ```

   Identify the exact existing service before changing its environment or restarting it. Do not start a second `npm start` process beside the current one.

Already-installed mobile APKs use http://43.204.221.160 (HTTP port 80). Preserve the existing port-80/default Nginx server while adding a new hostname-specific vhost. Before changing any default server, inspect active server names with `sudo nginx -T 2>/dev/null | grep -E 'listen|server_name'` and keep its old route working until a new HTTPS mobile build is installed.

## Install Nginx and Certbot

Use the package instructions that match the `ID` and `VERSION_ID` shown by `/etc/os-release`; do not mix distribution commands. For Ubuntu/Debian, a typical install is:

```sh
sudo apt update
sudo apt install -y nginx snapd
sudo snap install core
sudo snap refresh core
sudo snap install --classic certbot
sudo ln -s /snap/bin/certbot /usr/bin/certbot
certbot --version
sudo certbot plugins
```

For Amazon Linux 2023, install Nginx with `sudo dnf install -y nginx`; Certbot installation depends on the exact AMI/release. Follow the current Certbot Nginx instructions for that OS rather than using Ubuntu's `apt`/Snap commands blindly. Confirm `certbot --version` and `certbot plugins` list `nginx` before continuing. If a Certbot binary already exists, inspect it before creating the symlink.

## Install the HTTP bootstrap config

First confirm `curl http://127.0.0.1:5000/api/health` succeeds on EC2. Copy `backend/deploy/nginx/smritic-care-api.bootstrap.conf` to the Nginx site config and replace the placeholder with your real host, for example `api.YOUR_DOMAIN.com` after substituting your owned domain.

On Ubuntu/Debian, a typical site path is `/etc/nginx/sites-available/smritic-care-api-https`, enabled with a symlink under `/etc/nginx/sites-enabled/`. On Amazon Linux, a typical included path is `/etc/nginx/conf.d/smritic-care-api-https.conf`. Confirm the include paths in `/etc/nginx/nginx.conf` first. Keep the current default/API site intact while adding this hostname-specific vhost.

Set `API_DOMAIN` to the real hostname and `APP_DIR` to the deployed backend directory. On Ubuntu/Debian:

```sh
API_DOMAIN=api.YOUR_DOMAIN.com
APP_DIR=/absolute/path/to/SmritiCare/backend
SITE=/etc/nginx/sites-available/smritic-care-api-https
sudo sed "s/api.YOUR_DOMAIN.com/${API_DOMAIN}/g" "$APP_DIR/deploy/nginx/smritic-care-api.bootstrap.conf" | sudo tee "$SITE" >/dev/null
sudo nginx -t
if [ ! -e /etc/nginx/sites-enabled/smritic-care-api-https ]; then sudo ln -s "$SITE" /etc/nginx/sites-enabled/smritic-care-api-https; fi
sudo nginx -t
sudo systemctl enable --now nginx
```

On Amazon Linux, use `SITE=/etc/nginx/conf.d/smritic-care-api-https.conf` and the same `sed` command. If that dedicated target already exists, inspect and back it up before replacing it. Do not overwrite the existing default/API site. `enable --now` starts Nginx if stopped and configures it to start on boot; if it is already running, a later `systemctl reload nginx` applies a valid config without stopping Express.

Before applying any Nginx change, run `sudo nginx -t`. When it passes, `sudo systemctl reload nginx` applies the config without stopping Express. Check `sudo systemctl status nginx --no-pager`. The bootstrap intentionally returns 404 for ordinary HTTP requests; it does not send API data without TLS.

## Issue and install the HTTPS certificate

Run this only after DNS points to EC2, Nginx serves the hostname on port 80, and the security group permits TCP/80 from the internet. Let's Encrypt HTTP-01 validation uses port 80.

```sh
sudo certbot --nginx -d api.YOUR_DOMAIN.com --redirect
```

Replace the domain with the exact owned hostname. Certbot will ask for an email and agreement, obtain the certificate, update Nginx to listen on 443, and configure HTTP-to-HTTPS redirection. Review the generated site file and run `sudo nginx -t` before reloading Nginx. The optional `smritic-care-api.https.conf.template` is a reference for the final proxy behavior; install it only after the certificate files exist, and never enable it alongside the bootstrap file to avoid duplicate Nginx server blocks.

## Install the final HTTPS proxy

After Certbot has issued the certificate, install the final template in place of the bootstrap config. Set the same actual values used earlier:

```sh
API_DOMAIN=api.YOUR_DOMAIN.com
APP_DIR=/absolute/path/to/SmritiCare/backend
SITE=/etc/nginx/sites-available/smritic-care-api-https
sudo sed "s/api.YOUR_DOMAIN.com/${API_DOMAIN}/g" "$APP_DIR/deploy/nginx/smritic-care-api.https.conf.template" | sudo tee "$SITE" >/dev/null
sudo nginx -t
sudo systemctl reload nginx
```

On Amazon Linux, set `SITE=/etc/nginx/conf.d/smritic-care-api-https.conf`. The reload applies the HTTPS proxy and redirect config after syntax validation; Express remains running.

## Enable the exact CORS origin after HTTPS works

The backend now reads `HOST` and `CORS_ORIGINS` from its process environment (the existing `.env` is loaded by `dotenv/config`). Preserve all existing secret values. Add:

```dotenv
CORS_ORIGINS=https://smriti-care-pi.vercel.app
```

Add another **exact** origin separated by a comma only for a Vercel preview URL you intend to support. Do not use `*`. Since requests use a Bearer `Authorization` header rather than cookies, the API does not enable credentialed CORS.

Use the existing process manager to deploy the backend build and apply this variable. This may restart the backend and briefly interrupt API requests; do it only after identifying the active service and planning the cutover. Leave `HOST` unchanged during this step so already-installed mobile builds can keep using the legacy endpoint while you migrate clients. Then verify locally on EC2 and over HTTPS:

```sh
curl --fail --show-error http://127.0.0.1:5000/api/health
curl --fail --show-error https://api.YOUR_DOMAIN.com/api/health
```

Once the new HTTPS health endpoint passes through Nginx, remove TCP/5000 from every attached security group and verify port 5000 is unreachable from outside. Nginx reaches Express on loopback and needs no inbound rule for port 5000. The currently installed mobile APK uses the legacy raw-IP HTTP route on port 80, so preserve that existing Nginx route during this staged migration. After the new mobile build is rolled out, inspect the existing Nginx upstream, set `HOST=127.0.0.1` in the backend `.env`, and restart the current service once; this may briefly interrupt requests. Verify local and HTTPS health again. When existing mobile users have updated, retire the old raw-IP/default HTTP proxy by returning 404 or redirecting to the HTTPS hostname; keep port 80 available for the hostname redirect and Certbot renewals.

## Verification commands

```sh
# Nginx syntax and service
sudo nginx -t
sudo systemctl status nginx --no-pager

# Certificate details
sudo certbot certificates
echo | openssl s_client -servername api.YOUR_DOMAIN.com -connect api.YOUR_DOMAIN.com:443 2>/dev/null | openssl x509 -noout -subject -issuer -dates

# HTTP redirects to HTTPS (expect 301 and a Location: https://... header)
curl -sS -D - -o /dev/null http://api.YOUR_DOMAIN.com/api/health

# API process and database readiness through HTTPS
curl --fail --show-error https://api.YOUR_DOMAIN.com/api/health
curl --fail --show-error https://api.YOUR_DOMAIN.com/api/health/ready

# CORS preflight for the production Vercel origin (expect matching Allow-Origin,
# and Authorization/Content-Type in Allow-Headers)
curl -i -X OPTIONS https://api.YOUR_DOMAIN.com/api/auth/login \
  -H 'Origin: https://smriti-care-pi.vercel.app' \
  -H 'Access-Control-Request-Method: POST' \
  -H 'Access-Control-Request-Headers: authorization,content-type'

# Renewal simulation and timer presence
sudo certbot renew --dry-run
systemctl list-timers --all | grep -i certbot || true
```

## Vercel and mobile cutover

In the Vercel project, set `VITE_API_BASE_URL` to `https://api.YOUR_DOMAIN.com` for Production and for any Preview/Development environment that has a corresponding exact CORS origin. This value is public browser configuration, not a secret. Vercel applies environment changes to new deployments, so redeploy after changing it.

New mobile production builds now require `EXPO_PUBLIC_API_BASE_URL` and reject non-HTTPS origins. Set the value in the Expo `production` environment before building. For example, after replacing the placeholder with your real domain:

```sh
eas env:set --name EXPO_PUBLIC_API_BASE_URL --value https://api.YOUR_DOMAIN.com --environment production --visibility plaintext
eas env:set --name EXPO_PUBLIC_API_BASE_URL --value https://api.YOUR_DOMAIN.com --environment preview --visibility plaintext
```

These `EXPO_PUBLIC_` values are embedded in the mobile app and are public configuration, never secrets. Development builds keep using the Android emulator/iOS localhost URLs. Build an installable preview for testing with `eas build --platform android --profile preview`. Existing installed APKs still contain the old HTTP endpoint; keep the legacy raw-IP HTTP route until a new mobile build configured with the real HTTPS API origin has been installed and verified from a non-Wi-Fi network. Test login, `/api/auth/me`, tasks, memory listing, and a small media upload. Mobile native requests without a browser `Origin` header are not blocked by CORS; JWT authentication stays unchanged.

The runbook and templates prepare the migration, but a working production endpoint still depends on your actual owned domain, its DNS record, the EC2 OS, the active process manager, certificate issuance, and the staged client cutover.
