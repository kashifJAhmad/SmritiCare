#                              🧠 SmritiCare

<div align="center">
  <img src="assets/images/logo.png" alt="SmritiCare logo" width="150" />
  <h1>SmritiCare</h1>
  <p><strong>Memory support and caregiver coordination, built around privacy and patient choice.</strong></p>
  <p>
    <a href="https://github.com/kashifJAhmad/SmritiCare"><img src="https://img.shields.io/badge/React%20Native-0.86.3-61DAFB?logo=react&logoColor=white" alt="React Native 0.86.3"></a>
    <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5.8%2B-3178C6?logo=typescript&logoColor=white" alt="TypeScript"></a>
    <a href="https://expressjs.com/"><img src="https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white" alt="Express 5"></a>
    <a href="https://www.prisma.io/"><img src="https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma&logoColor=white" alt="Prisma 7"></a>
    <a href="https://supabase.com/database"><img src="https://img.shields.io/badge/PostgreSQL-Supabase-3FCF8E?logo=supabase&logoColor=white" alt="Supabase PostgreSQL"></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="MIT License"></a>
  </p>
</div>

SmritiCare is a supportive platform for people experiencing memory difficulties and the people they trust to help care for them. The repository contains an Android application, a browser-based web application, and a shared Express API backed by PostgreSQL. It brings personal memories, everyday routines, caregiver coordination, and selected medical records into one application.

> **Care note:** SmritiCare is an assistance and organization tool. It is not a medical device and does not diagnose, treat, or replace professional medical advice.
---

## 📱 Application Screenshots

<table align="center" width="100%" border="0" cellpadding="14" cellspacing="0">
<tr>
<td align="center" width="50%" valign="top">
<strong>Patient Home Page</strong><br><br>
<img src="docs/screenshots/patient-home.jpg" alt="SmritiCare Patient Home Page" width="240" />
</td>
<td align="center" width="50%" valign="top">
<strong>Caregiver Home Page</strong><br><br>
<img src="docs/screenshots/caregiver-dashboard.webp" alt="SmritiCare Caregiver Dashboard" width="240" />
</td>
</tr>
</table>

---

## 🏗️ System Architecture

<p align="center">
  <img
    src="docs/screenshots/kashifJAhmad-SmritiCare-diagram%20(1).png"
    alt="SmritiCare System Architecture and Application Flow"
    width="60%"
  />
</p>

---

## Contents

- [Application Screenshots](#-application-screenshots)
- [System Architecture](#-system-architecture)
- [Vision](#vision)
- [Features and implementation status](#features-and-implementation-status)
- [Technology](#technology)
- [Architecture](#architecture)
- [Repository layout](#repository-layout)
- [Database model](#database-model)
- [Authentication and security](#authentication-and-security)
- [Medical document workflow](#medical-document-workflow)
- [API reference](#api-reference)
- [Local development](#local-development)
- [Configuration](#configuration)
- [Deployment](#deployment)
- [Testing](#testing)
- [Screenshots and assets](#screenshots-and-assets)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)
- [Project information](#project-information)

## Vision

Memory difficulties can make routines, personal history, and communication with loved ones harder to manage. SmritiCare aims to make these everyday supports easier to access while helping patients and caregivers coordinate around information the patient chooses to share.

The intended users are:

- **Patients**, who can keep personal memories, manage schedules, and choose whether to share information such as location or medical records.
- **Caregivers**, who can connect through the application and use the patient information and tools permitted by the active connection and the patient's separate consent settings.

The product emphasizes understandable interfaces, patient ownership, and explicit authorization. It is not a clinical assessment or emergency dispatch service.

## Features and implementation status

The items below describe features represented in the current application and backend source. A source implementation does not, by itself, mean that production infrastructure, a physical device, or a real AWS account has been tested.

| Area                           | Current implementation                                                                                                                                                                                                                                           |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Patient and caregiver accounts | Signup, login, roles, profiles, and authenticated sessions through the backend API.                                                                                                                                                                              |
| Caregiver connections          | Patient/caregiver connection codes, connection requests, and connection removal APIs and screens.                                                                                                                                                                |
| Memory journal                 | Text memories and image/audio media references, with patient ownership and creator/updater attribution.                                                                                                                                                          |
| Medical documents              | PDF, JPEG, and PNG upload and metadata APIs; patient ownership; separate uploader identity; private S3 object keys; short-lived signed download URLs; soft archive.                                                                                              |
| Medical access                 | Separate patient-controlled grants for document viewing, uploading, downloading, archiving, and appointment management. Existing caregiver connections do not automatically grant medical access.                                                                |
| Doctor appointments            | Patient-owned appointment create, list, detail, update, and archive APIs and Android screens.                                                                                                                                                                    |
| Tasks and reminders            | Patient schedules and caregiver-to-patient task APIs, completion state, and local notification support.                                                                                                                                                          |
| Location sharing               | Android location collection services, patient sharing state, queued location history, and caregiver history endpoints. Collection depends on device permissions, OS background behavior, network, and patient settings.                                          |
| Alerts and emergency contacts  | Backend alert lifecycle endpoints and emergency contact management. The app also provides contact/call assistance; the API should not be understood as a staffed emergency response service.                                                                     |
| Cognitive engagement           | Ten game screens are present in the Android source, with game results and cognitive-score records. These scores are engagement information, not clinical diagnoses.                                                                                              |
| Offline support                | Local SQLite persistence and a retryable synchronization queue for supported records such as memories, tasks, profiles, game results, cognitive scores, and alerts. Medical documents and private file contents are not part of that general queue.              |
| Web experience                 | A separate React/Vite app with authentication, dashboard, memories, reminders, caregiver, location, profile, and settings pages. The typed web API client includes medical endpoints; the current page inventory does not include a dedicated Medical Help page. |

The backend includes automated tests for authorization, ownership, synchronization, upload-route handling, medical access, document upload behavior, and appointment behavior. AWS and PostgreSQL behavior in unit/regression tests is mocked where appropriate; those tests are not proof of a real S3 transfer or a physical-device workflow.

## Technology

| Layer                                  | Technologies found in the repository                                                                                                                                                                |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Android application                    | React Native 0.86.3, React, TypeScript, native Android/Kotlin code, React Native CLI build. Expo-related app metadata and native modules are also present; this is not an Expo Go-only application. |
| Mobile persistence and device services | Nitro SQLite, AsyncStorage, NetInfo, Notifee, geolocation service, image picker, voice recognition, and audio support.                                                                              |
| Web application                        | React, TypeScript, Vite, React Router, Tailwind CSS, and Lucide icons.                                                                                                                              |
| Backend                                | Node.js, Express 5, TypeScript, Multer, and REST endpoints.                                                                                                                                         |
| Data access                            | Prisma 7 with the PostgreSQL driver adapter.                                                                                                                                                        |
| Database                               | Supabase-hosted PostgreSQL.                                                                                                                                                                         |
| Authentication                         | Application-managed email/password authentication, bcrypt password hashing, and signed JWT bearer tokens.                                                                                           |
| File storage                           | AWS S3 through the AWS SDK; application-managed media is stored as private objects and accessed through temporary signed URLs.                                                                      |
| Deployment tooling and runbooks        | EC2-oriented backend deployment guidance, Nginx reverse-proxy templates, PM2 operator references, HTTPS/Certbot guidance, and Vercel web deployment notes.                                          |

## Architecture

```mermaid
flowchart LR
    subgraph Clients
        Android["Android app<br/>React Native + TypeScript"]
        Local["App-local SQLite<br/>and AsyncStorage"]
        Browser["Web app<br/>React + Vite"]
        Android <--> Local
    end

    subgraph Service["Express API"]
        Proxy["HTTPS reverse proxy<br/>Nginx, when deployed"]
        API["Node.js + Express"]
        JWT["JWT authentication<br/>and role checks"]
        Routes["REST routes"]
        Controllers["Controllers"]
        Services["Application services"]
        Proxy --> API
        API --> JWT --> Routes --> Controllers --> Services
    end

    subgraph Data["Backend data and media"]
        Prisma["Prisma 7"]
        Postgres[("Supabase<br/>PostgreSQL")]
        S3[("Private AWS S3")]
        Prisma --> Postgres
        Services --> Prisma
        Services --> S3
    end

    Android -->|"HTTPS / JSON / multipart"| Proxy
    Browser -->|"HTTPS / JSON / multipart"| Proxy
    Services -->|"short-lived signed reads"| S3
```

The Android and web clients call the Express API. Authentication middleware verifies bearer tokens before protected routes reach controllers. Controllers delegate validation and business rules to services; Prisma reads and writes PostgreSQL. The backend stores stable S3 object keys in database records and issues short-lived URLs after authorization. Mobile synchronization uses local storage and the /api/sync endpoints for supported data types.

The deployment runbook describes an EC2-hosted API behind Nginx TLS termination. PM2 is an operational process-manager reference; this repository does not include a PM2 process definition. A deployment diagram describes the intended/documented topology, not live monitoring evidence.

## Repository layout

```text
SmritiCare/
├── App.tsx                         # Android app initialization and screen routing
├── android/                        # React Native Android project
├── assets/                         # App logo, icons, splash and platform artwork
├── src/
│   ├── components/                 # Shared mobile UI components
│   ├── constants/                  # API and app constants
│   ├── database/                   # SQLite schema, initialization and repositories
│   ├── hooks/                      # Mobile hooks
│   ├── models/                     # Mobile data types
│   ├── screens/                    # Patient, caregiver, games and medical screens
│   ├── services/                   # API, authentication, location and sync services
│   ├── theme/                      # Mobile theme
│   └── utils/                      # Shared mobile helpers
├── backend/
│   ├── prisma/                     # Prisma schema and PostgreSQL migrations
│   ├── src/
│   │   ├── config/                 # Database setup
│   │   ├── controllers/            # HTTP request handlers
│   │   ├── middleware/             # Authentication and request handling
│   │   ├── routes/                 # Express route definitions
│   │   ├── services/               # Business logic and storage
│   │   └── server.ts               # Backend entry point
│   ├── tests/                      # Backend regression tests
│   └── deploy/                     # Nginx templates and deployment runbook
├── web/
│   ├── public/                     # Web public assets
│   └── src/
│       ├── api/                    # Typed web API client
│       ├── auth/                   # Web authentication state
│       ├── components/             # Shared web components
│       └── pages/                  # Web application pages
├── docs/                           # Project documentation
├── app.json                        # Mobile app metadata and native module configuration
├── package.json                    # Mobile scripts and dependencies
└── LICENSE                         # Repository license file
```

## Database model

The Prisma schema is at **[backend/prisma/schema.prisma](backend/prisma/schema.prisma)**. It uses a shared User model with a UserRole and relationships to patient-owned data.

| Model group               | Models                                                                                         | Purpose                                                                                        |
| ------------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Accounts and care network | User, CaregiverConnectionRequest, CaregiverPatient, CaregiverInvite                            | Patient/caregiver identities, requests, active connections, and invites.                       |
| Patient support           | Memory, Task, EmergencyContact, PatientLocation, PatientLocationHistory, Alert                 | Patient memories, schedules, trusted contacts, current/history location, and caregiver alerts. |
| Caregiver records         | CaregiverObservation, CaregiverObservationAuditEntry, CaregiverAssessment, CognitiveAuditEntry | Caregiver observations and assessments with related history/audit records.                     |
| Cognitive engagement      | Game, GameResult, CognitiveScore                                                               | Game catalog, results, and patient score dimensions.                                           |
| Media lifecycle           | MemoryMediaDeletion                                                                            | Durable records used by the memory-media deletion/retry flow.                                  |
| Medical help              | MedicalDocument, MedicalAccessGrant, DoctorAppointment                                         | Patient-owned document metadata, granular caregiver grants, and patient-owned appointments.    |

Foreign keys, indexes, uniqueness constraints, defaults, and delete behavior are defined in the schema and PostgreSQL migrations. Medical records reference the patient as owner; MedicalDocument.uploaderId separately records the authenticated uploader. A MedicalAccessGrant is unique per patient-caregiver pair, defaults permissions to denied, and includes a revocation timestamp. Medical document and appointment rows support soft deletion/archive fields.

The migration directory is **[backend/prisma/migrations-postgresql](backend/prisma/migrations-postgresql)**. Existing installations can have migration-history or schema differences; compare the target database and its migration ledger before applying migrations. Do not use a database reset as a setup shortcut.

## Authentication and security

- Signup and login are handled by the Express application. Passwords are hashed with bcrypt; successful authentication returns an application JWT.
- Protected routes use bearer-token authentication middleware. Patient/caregiver identity is derived from the verified token, while ownership and connection checks are enforced by backend services.
- Medical API authorization distinguishes document viewing, upload, download, archive, and appointment management. A caregiver connection by itself does not grant medical access.
- Medical S3 objects are private. The API authorizes requests before generating signed URLs; the URL is temporary and should be treated as sensitive while valid.
- The backend uses DATABASE_URL at runtime. Prisma CLI configuration selects DIRECT_URL first and falls back to DATABASE_URL.
- The checked-in security migration revokes table privileges from Supabase Data API roles, enables row-level security on selected sensitive tables, and defines deny policies. The Express API uses its server-side database connection and performs application authorization; the database owner role is trusted and RLS is not forced. Verify the effective role, grants, and policies in each environment.
- Local secrets belong in ignored environment files or the deployment secret store. Never commit database URLs, JWT secrets, AWS credentials, signed URLs, patient records, or uploaded documents.
- Mobile authentication tokens are stored using AsyncStorage in the current implementation. Moving credentials to platform-secure storage is a reasonable hardening improvement; do not assume AsyncStorage provides hardware-backed secret storage.

## Medical document workflow

The document API uses an authenticated multipart request and a private storage flow:

**Android or web client → HTTPS proxy (when deployed) → Express authentication → Multer validation → medical document controller/service → private S3 → Prisma → PostgreSQL.**

- The upload route is POST /api/medical/documents/upload; its multipart file field is file.
- The route currently accepts PDF, JPEG, and PNG, with a maximum request file size of 20 MiB.
- Document metadata includes title, type, optional doctor/hospital/date/notes, MIME type, file size, patient owner, uploader, timestamps, and a stable storage key.
- Caregivers must have an active connection and the appropriate active medical grant for the requested operation.
- Download URLs are created only after backend authorization and are short-lived (the storage service currently configures a 120-second lifetime).
- Archive/delete through the document API is a soft-delete operation. It does not delete the S3 object as part of ordinary archiving.
- The source includes cleanup logic for newly uploaded objects when a database write is confirmed to have failed. Unit tests mock storage; a real bucket upload/retrieval must be tested with approved isolated credentials.

A route-dispatch issue that once prevented successful Multer requests from reaching the upload controller is covered by a backend regression test. It is considered a code regression check, not proof of production upload operation.

## API reference

All paths below are mounted by the current Express app. Unless marked public, endpoints use bearer-token authentication. Request validation and role/ownership checks are applied by the backend; do not infer access from the route name alone.

| Method                        | Endpoint                                                                                                           | Description                                                                       | Authentication               |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- | ---------------------------- |
| GET                           | /api/health                                                                                                        | Process health response.                                                          | Public                       |
| GET                           | /api/health/ready                                                                                                  | Readiness check including PostgreSQL query.                                       | Public                       |
| POST                          | /api/auth/signup                                                                                                   | Create an account.                                                                | Public                       |
| POST                          | /api/auth/login                                                                                                    | Authenticate and return session data.                                             | Public                       |
| GET, PUT                      | /api/auth/me                                                                                                       | Read or update the authenticated profile.                                         | JWT                          |
| POST                          | /api/auth/profile-image                                                                                            | Upload a profile image (multipart field image).                                   | JWT                          |
| GET                           | /api/caregiver-connections/patient-code, /api/caregiver-connections/patients, /api/caregiver-connections/caregiver | Read the authenticated user's patient code or connection summary.                 | JWT                          |
| POST                          | /api/caregiver-connections/connect-patient, /api/caregiver-connections/invite, /api/caregiver-connections/connect  | Create or accept a patient/caregiver connection using the supported code flow.    | JWT                          |
| DELETE                        | /api/caregiver-connections/:id                                                                                     | Remove a connection.                                                              | JWT                          |
| GET, POST                     | /api/caregiver-ecosystem/connection-requests                                                                       | List or send connection requests.                                                 | JWT                          |
| POST                          | /api/caregiver-ecosystem/connection-requests/:id/:action                                                           | Apply a supported request action.                                                 | JWT                          |
| GET, POST, PUT, DELETE        | /api/caregiver-ecosystem/patients/:patientId/observations[/:id]                                                    | Create, view, update, remove caregiver observations.                              | JWT                          |
| GET                           | /api/caregiver-ecosystem/patients/:patientId/observations/:id/audit                                                | Read observation audit history.                                                   | JWT                          |
| GET, POST                     | /api/caregiver-ecosystem/patients/:patientId/assessments                                                           | List or create caregiver assessments.                                             | JWT                          |
| PUT                           | /api/caregiver-ecosystem/patients/:patientId/assessments/:id                                                       | Update a caregiver assessment.                                                    | JWT                          |
| GET                           | /api/caregiver-ecosystem/patients/:patientId/assessment-audit                                                      | Read assessment audit history.                                                    | JWT                          |
| POST                          | /api/caregiver-ecosystem/location-history                                                                          | Submit a location history record.                                                 | JWT                          |
| GET                           | /api/caregiver-ecosystem/patients/:patientId/location-history                                                      | Read authorized location history.                                                 | JWT                          |
| GET                           | /api/medical/access                                                                                                | List connected caregivers and their medical grants for the authenticated patient. | JWT; patient authorization   |
| POST, PUT, DELETE             | /api/medical/access/:caregiverId                                                                                   | Grant, update, or revoke a caregiver's medical permissions.                       | JWT; patient authorization   |
| GET                           | /api/medical/patients/:patientId/access                                                                            | Read caregiver access for a patient.                                              | JWT; backend authorization   |
| POST                          | /api/medical/documents/upload                                                                                      | Upload a PDF/JPEG/PNG document (multipart field file).                            | JWT; owner or upload grant   |
| GET                           | /api/medical/documents                                                                                             | List authorized patient documents.                                                | JWT; owner or view grant     |
| GET                           | /api/medical/documents/:id                                                                                         | Read authorized document metadata.                                                | JWT; owner or view grant     |
| GET                           | /api/medical/documents/:id/download                                                                                | Generate an authorized temporary download URL.                                    | JWT; owner or download grant |
| PUT, DELETE                   | /api/medical/documents/:id                                                                                         | Update metadata or archive a document.                                            | JWT; backend permission      |
| GET, POST                     | /api/medical/appointments                                                                                          | List or create patient appointments.                                              | JWT; owner or manage grant   |
| GET, PUT, DELETE              | /api/medical/appointments/:id                                                                                      | Retrieve, update, or archive a patient appointment.                               | JWT; owner or manage grant   |
| GET, POST, PUT, PATCH, DELETE | /api/tasks, /api/tasks/:id, /api/tasks/:id/complete, /api/tasks/patient/:patientId[/:taskId...]                    | Patient and caregiver task operations.                                            | JWT                          |
| GET, POST, PUT, DELETE        | /api/emergency-contacts, /api/emergency-contacts/:id                                                               | Manage emergency contacts.                                                        | JWT                          |
| GET, POST, PUT, DELETE        | /api/memories, /api/memories/:id, /api/memories/patient/:patientId[/:id]                                           | Read and manage memories under backend ownership rules.                           | JWT                          |
| POST                          | /api/memories/upload, /api/memories/upload/patient/:patientId                                                      | Upload memory media (multipart field file).                                       | JWT                          |
| PUT, DELETE                   | /api/location                                                                                                      | Update or remove the authenticated user's current location.                       | JWT                          |
| GET                           | /api/location/patient/:patientId                                                                                   | Read a patient location subject to backend authorization.                         | JWT                          |
| POST, GET                     | /api/games/result, /api/games/results, /api/games/cognitive-score, /api/games/cognitive-scores                     | Submit and read game results and cognitive scores.                                | JWT                          |
| GET                           | /api/games/patient/:patientId/results, /api/games/patient/:patientId/cognitive-scores                              | Read authorized patient game results and scores.                                  | JWT                          |
| POST, GET                     | /api/sync/push, /api/sync/pull                                                                                     | Push supported queued changes and pull server changes.                            | JWT                          |
| GET, POST                     | /api/alerts                                                                                                        | List or create alerts.                                                            | JWT                          |
| POST                          | /api/alerts/:id/acknowledge, /api/alerts/:id/resolve                                                               | Acknowledge or resolve an alert.                                                  | JWT                          |

Bracketed segments in the table (for example, [/:id]) abbreviate separate route variants; they are not literal URL characters.

### Example: authenticated medical upload

The following local-development example shows the multipart field and endpoint. Replace the placeholder with a test JWT and a local sample file; never put a real token in documentation or shell history.

    curl -X POST http://localhost:5000/api/medical/documents/upload \
      -H "Authorization: Bearer <TEST_JWT>" \
      -F "file=@./sample-prescription.pdf;type=application/pdf" \
      -F "title=Prescription" \
      -F "documentType=PRESCRIPTION"

The API returns document metadata, not a permanent public S3 URL. Use the authorized download endpoint to request a temporary URL.

## Local development

### Prerequisites

- Node.js **22.12 or later** (satisfies the root mobile and web package engine requirements).
- npm.
- Android Studio, Android SDK, and an emulator or USB-connected Android device for mobile development.
- A PostgreSQL database for local backend work. Prefer an isolated development or staging database, not production.
- AWS credentials with narrowly scoped access to a non-production private bucket only when exercising S3 code against AWS. Mocked tests do not need AWS access.

### Clone the repository

    git clone https://github.com/kashifJAhmad/SmritiCare.git
    cd SmritiCare

### Configure the backend

    cd backend
    npm ci
    cp .env.example .env

Populate the local file with values appropriate to your isolated environment. At minimum, the backend example documents PORT, HOST, JWT_SECRET, CORS_ORIGINS, DATABASE_URL, DIRECT_URL, AWS_REGION, and S3_BUCKET_NAME. Do not reuse production secrets for local work.

Generate the Prisma client and validate the schema:

    npx prisma validate --config prisma.config.ts
    npx prisma generate --config prisma.config.ts

Start the backend:

    npm run dev

The development server defaults to port 5000. Health routes are available at /api/health and /api/health/ready; the readiness route checks database connectivity.

PostgreSQL migrations are under prisma/migrations-postgresql. Apply migrations only to a deliberately selected isolated development database after reviewing the SQL and migration history. Production migration history has previously required reconciliation; do not treat a copied schema or a missing ledger row as proof that a migration is safe to replay.

### Run the Android application

From the repository root, in a second terminal:

    npm ci
    npm start

Then launch the Android app:

    npm run android

For the Android emulator, development API configuration uses http://10.0.2.2:5000; other development platforms use the local API address defined in src/constants/api.ts. A physical device needs a network path to the development backend. The production build uses the HTTPS API origin configured in that same source file.

### Run the web application

    cd web
    npm ci
    cp .env.example .env.local

Set VITE_API_BASE_URL to the API origin for the environment. Start Vite:

    npm run dev

The web package also provides npm run typecheck, npm run build, and npm run preview.

### Useful quality checks

Run each command from the indicated directory:

    # Repository root: mobile static checks and Jest
    npx tsc --noEmit
    npm test
    npm run lint

    # backend/
    npm run build
    npm test

    # web/
    npm run typecheck
    npm run build

The backend npm test script builds the backend and runs the registered regression suite. The web package currently has typecheck and build scripts but no dedicated test script.

## Configuration

Environment files contain secrets and must remain local or be stored in an approved secret manager. The repository ignores local .env files and includes examples with names only for configuration guidance.

| Variable                                                   | Used by                  | Purpose                                                                                             |
| ---------------------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------- |
| DATABASE_URL                                               | Backend runtime          | PostgreSQL connection used by the Express/Prisma client.                                            |
| DIRECT_URL                                                 | Prisma CLI configuration | Preferred connection for Prisma CLI database operations; falls back to DATABASE_URL when absent.    |
| JWT_SECRET                                                 | Backend                  | Signs and verifies application JWTs.                                                                |
| PORT, HOST                                                 | Backend                  | HTTP listener configuration; defaults are defined by the server.                                    |
| CORS_ORIGINS                                               | Backend                  | Comma-separated browser-origin allowlist.                                                           |
| AWS_REGION, S3_BUCKET_NAME                                 | Backend                  | Region and private S3 bucket configuration; AWS SDK credentials come from the SDK credential chain. |
| VITE_API_BASE_URL                                          | Web build/runtime        | Public API origin used by the browser client. Never put secrets in a VITE\_ variable.               |
| NODE_ENV, BACKEND_PUBLIC_URL, STAGING_SUPABASE_PROJECT_REF | Staging scripts          | Staging environment selection and public URL configuration where applicable.                        |

Mobile API origin selection is currently defined in src/constants/api.ts rather than an environment-variable example. Keep development, staging, and production API targets distinct.

## Deployment

The repository documents this deployment shape:

- **Web:** Vite build output suitable for Vercel hosting. Configure the web project's root directory as web, build command as npm run build, and output directory as dist.
- **Backend:** Node.js/Express service built from backend/, with Supabase PostgreSQL and private S3 configuration.
- **API edge:** Nginx reverse proxy with HTTPS certificates managed through Certbot, as described in **[backend/deploy/README.md](backend/deploy/README.md)**.
- **Compute/process:** The deployment runbook discusses EC2 and PM2 operations, but does not include a checked-in PM2 process definition. Confirm the actual instance, process manager, environment, and rollback target before changing a running service.
- **Database:** Prisma migrations live in the repository and must be reviewed and applied through the approved environment-specific process. Do not point local commands at production casually.
- **Mobile:** Android builds use the checked-in native Android project. Preserve application ID, signing configuration, user data, and existing release artifacts when preparing an update.

Deployment notes are operational guidance, not evidence that a particular production release, S3 upload, or end-to-end workflow has been verified. Use staging synthetic data for integration tests and keep production data out of test runs.

## Testing

The repository has automated tests in backend/tests and focused mobile Jest tests alongside services and medical screens. They cover, among other areas:

- JWT/auth response handling and mobile session storage.
- Sync ownership and queue behavior.
- Caregiver connections, observations, assessments, and permissions.
- Medical access grants, document ownership/upload validation, and appointments.
- Upload-route dispatch and Multer error handling.
- Private storage service behavior using mocked AWS SDK calls.
- Memory media deletion and profile-image upload recovery.

These suites provide local regression evidence. Mocked S3 tests do not perform a real AWS upload, and unit tests do not establish production database, physical-device, or caregiver-to-patient end-to-end verification. Use `STAGING_VERIFICATION_CHECKLIST.md` for isolated staging checks and the installation guide for device setup.

## Screenshots and assets

The patient and caregiver screenshots and system architecture image are shown near the top of this README. The repository also includes application icons, splash artwork, and other visual assets.

## Roadmap

The following roadmap outlines potential areas of future development for SmritiCare. These items represent planned improvements and areas for exploration; they should not be interpreted as claims that the functionality is currently implemented or available.

### 1. Testing and Reliability
- Introduce staging end-to-end tests covering complete patient and caregiver workflows, including authenticated access, private-object uploads, retrieval, and failure scenarios.
- Expand automated regression testing to identify issues across mobile, web, backend, and database interactions.
- Improve validation of synchronization behavior under unreliable network conditions and interrupted sessions.

### 2. Security and Privacy
- Continue strengthening secure token storage, authentication flows, and session lifecycle management across mobile and web platforms.
- Review authorization boundaries and access controls for sensitive patient information and private medical documents.
- Improve security testing and privacy safeguards as the application evolves.

### 3. Data Synchronization and Offline Support
- Expand synchronization coverage for medical workflows that currently depend on an active internet connection.
- Improve conflict detection and resolution when patient or caregiver data is modified across multiple devices.
- Strengthen retry handling and recovery mechanisms for interrupted synchronization operations.

### 4. Background Operations and Observability
- Improve operational visibility into background location uploads, synchronization tasks, retry attempts, and permission changes.
- Introduce clearer diagnostic logs and error reporting to make production issues easier to investigate.
- Strengthen monitoring of background processes while avoiding unnecessary collection or exposure of sensitive information.

### 5. Deployment and Operations
- Establish a documented and repeatable deployment pipeline for development, staging, and production environments.
- Introduce environment-specific approvals, configuration validation, and release checks.
- Document backup, recovery, and rollback procedures to support safer application updates.

### 6. Responsible Integrations and Future Expansion
- Explore optional AI-assisted capabilities and health-platform integrations where they provide meaningful value to patients and caregivers.
- Evaluate proposed integrations through product, consent, privacy, security, and applicable regulatory reviews before implementation.
- Prioritize transparency, user control, accessibility, and patient autonomy when considering new capabilities.

**Roadmap principle:** SmritiCare's future development should prioritize patient safety, data privacy, reliability, accessibility, and caregiver coordination. New functionality should be introduced only when it can be implemented responsibly, tested adequately, and maintained reliably.

## ©️ Copyright & Proprietary Software

**Copyright © 2026 SmritiCare Project Team. All Rights Reserved.**

SmritiCare is proprietary software developed and maintained by the SmritiCare Project Team.

Unless expressly authorized in writing by the applicable copyright holders, all rights to the software, source code, architecture, documentation, designs, and associated project materials are reserved.

### 🔐 Usage Restrictions

No permission or license is granted, whether express or implied, to:

- Copy, reproduce, or redistribute the software or substantial portions of its source code.
- Modify, adapt, translate, or create derivative works.
- Publish, sublicense, sell, rent, or commercially exploit the software.
- Repackage, host, or distribute the software as an independent product.
- Use project materials beyond the permissions expressly granted by the copyright holders.

Any permitted use, modification, distribution, or other form of access must be supported by prior written authorization from the applicable copyright holders.

### 🤝 Contributions & Ownership

Contributions to SmritiCare are subject to the project's proprietary licensing terms and applicable agreements with the copyright holders.

Submitting code, documentation, designs, or other materials does not automatically grant permission to use, distribute, sublicense, or commercially exploit SmritiCare.

Contributors should ensure that submitted materials are original or appropriately authorized for inclusion in the project.

### ⚖️ Legal Notice

Unauthorized reproduction, modification, distribution, or commercial exploitation of SmritiCare is prohibited to the extent permitted by applicable law.

All rights not expressly granted in writing are reserved by the applicable copyright holders.

For licensing permissions, commercial inquiries, or other authorized usage requests, please contact the project owner or authorized maintainers.

**SmritiCare — Built with purpose, protected by ownership, and driven by collaboration.**

## 📌 Project Information

| Detail | Information |
|---|---|
| **Project Name** | SmritiCare |
| **Project Repository** | [SmritiCare](https://github.com/kashifJAhmad/SmritiCare) |
| **Repository Owner** | [@kashifJAhmad](https://github.com/kashifJAhmad) |
| **Project Category** | Healthcare Technology · Memory Support · Caregiver Coordination |
| **Platform** | Android Application · Web Application · REST API |
| **License** | MIT |

### 👥 Team Matrix — Team MATRIX

We are **Team MATRIX**, a team working together to build SmritiCare with a shared vision of making memory support more accessible, improving caregiver coordination, and encouraging patient independence.

| Role | Team Member | GitHub Profile |
|---|---|---|
| 👑 Project Leader | **Ayesha Khan** | [@Ayeshaskhan17](https://github.com/Ayeshaskhan17) |
| 💻 Team Member | **Kashif Ahmad** | [@kashifJAhmad](https://github.com/kashifJAhmad) |
| 💻 Team Member | **Ziyauddin Kankurti** | [@KankurtiMohammadZiyaouddin](https://github.com/KankurtiMohammadZiyaouddin) |
| 💻 Team Member | **Ahtesham Khan** | [@AhteshamKhan7](https://github.com/AhteshamKhan7) |

### 🌟 Our Mission

SmritiCare is more than a technology project. It represents our commitment to building a supportive digital environment where individuals experiencing memory difficulties can maintain greater independence while staying connected with the people they trust.

Our focus is on:

- **Patient Autonomy:** Keeping patients in control of their personal information and sharing preferences.
- **Caregiver Coordination:** Helping trusted caregivers coordinate everyday support.
- **Memory Preservation:** Providing a space for personal memories and meaningful moments.
- **Privacy & Security:** Treating sensitive personal and medical information with care and responsibility.

### 🤝 Contributors & Acknowledgements

SmritiCare is built through teamwork, collaboration, and continuous improvement. We appreciate everyone who contributes to its development, documentation, testing, and maintenance.

A special thanks to all Team MATRIX members for their efforts and collaboration in bringing this project forward.

We welcome meaningful contributions that help improve SmritiCare.

---

> **Our Commitment:** SmritiCare is intended to support patient autonomy and caregiver coordination. Patient choice, informed consent, privacy, and responsible handling of sensitive information remain central to the project's development and operation.
