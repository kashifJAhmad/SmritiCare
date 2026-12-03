# SmritiCare web

Independent React, Vite, TypeScript, Tailwind CSS, and React Router application. It lives beside the React Native app and uses the existing Express API; it does not replace the mobile app or backend.

## Local development

Requirements: Node.js 22.12 or newer.

```sh
npm install
npm run dev
```

During development, the API client defaults to `http://localhost:5000`. Set `VITE_API_BASE_URL` in `web/.env.local` if your local backend uses a different origin. The frontend appends the backend's `/api/...` routes itself.

Run the production build locally with:

```sh
npm run build
npm run preview
```

The production build is emitted to `web/dist/`.

## Existing API integration

The UI uses the server's actual request and response shapes:

- `POST /api/auth/login` and `POST /api/auth/signup` return `{ token, user }`.
- `GET /api/auth/me` and `PUT /api/auth/me` read and update the signed-in profile.
- `GET /api/tasks`, `POST /api/tasks`, `PATCH /api/tasks/:id/complete`, and `DELETE /api/tasks/:id` manage reminders. Caregivers use the corresponding `/api/tasks/patient/:patientId...` routes.
- `GET /api/memories`, `POST /api/memories`, `PUT /api/memories/:id`, `DELETE /api/memories/:id`, and `POST /api/memories/upload` support notes and media. Caregivers can read a connected patient's memories through `GET /api/memories/patient/:patientId`; the backend has no caregiver write route for patient memories.
- `GET /api/alerts`, `POST /api/alerts/:id/acknowledge`, and `POST /api/alerts/:id/resolve` show and update existing alerts.
- `/api/caregiver-connections` patient-code, connect, caregiver, and patient routes power the care network screen.
- `GET /api/emergency-contacts` and `POST /api/emergency-contacts` power the settings contact list.
- `GET /api/health` is used by the settings connection check.

The backend currently implements its own email/password authentication with bcrypt and seven-day JWTs. The web app uses that API and stores the returned bearer token in the current browser tab's `sessionStorage`. The inspected backend does not authenticate through Supabase Auth, so this web app does not call Supabase Auth directly or place Supabase keys in the browser.

There is no AI-assistance endpoint in the existing backend. That page identifies this limitation and does not send health information to an AI provider. Password change/reset routes are also absent.

## Backend HTTPS requirement

The existing mobile configuration points to the EC2 service over plain HTTP (`http://43.204.221.160`). An HTTPS Vercel page must not call that HTTP endpoint: browsers block mixed-content requests, and production API configuration in this app rejects non-HTTPS origins. The backend Nginx/Certbot runbook and templates are in `backend/deploy/`.

Before connecting a production deployment, give the backend a TLS-enabled hostname, for example `https://api.your-domain.example`:

1. Use a domain you control and create DNS for the API hostname.
2. Terminate TLS with an AWS Application Load Balancer and ACM certificate, or configure Nginx on EC2 with a trusted certificate.
3. Proxy HTTPS requests to the existing Express service on port 5000. Keep the database and S3 credentials on the backend only.
4. Allow public HTTPS on port 443 at the TLS endpoint. Express CORS now uses the exact comma-separated `CORS_ORIGINS` allowlist; include the deployed Vercel site origin and any specific preview origins you intend to support. Bearer-token requests require the `Authorization` header during CORS preflight.
5. Verify `https://<api-host>/api/health` responds successfully.

Then set this **public URL only** as `VITE_API_BASE_URL` in the Vercel project's Production, Preview, and Development environments as appropriate:

```text
VITE_API_BASE_URL=https://api.your-domain.example
```

`VITE_` values are bundled into browser code. Configure only the API origin here—never JWT secrets, database credentials, Supabase service-role keys, AWS credentials, or AI provider keys.

## Vercel deployment

Import the repository into Vercel, then configure the project as follows:

- **Root Directory:** `web`
- **Framework Preset:** Vite
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Install Command:** `npm install` (default)
- **Environment Variable:** `VITE_API_BASE_URL` set to the HTTPS backend origin above

`vercel.json` includes an SPA rewrite so direct visits and refreshes on routes such as `/login` or `/app/reminders` load the Vite entry document. The `vercel.json` file belongs inside `web/`; Vercel's Root Directory setting is configured in the dashboard, not in this file.

Once the HTTPS endpoint is ready, push the web changes to the connected Git repository or choose **Deploy** in Vercel. Vercel creates a Preview deployment for non-production branches; verify the preview before deploying the production branch.
