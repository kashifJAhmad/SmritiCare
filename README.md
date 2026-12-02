# 🧠 SmritiCare

[![React Native](https://img.shields.io/badge/React%20Native-0.86.3-61DAFB.svg)](https://reactnative.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8%2B-3178C6.svg)](https://www.typescriptlang.org/)
[![Node.js & Express](https://img.shields.io/badge/Backend-Express%205%20%7C%20Node.js-green.svg)](https://expressjs.com/)
[![Prisma ORM](https://img.shields.io/badge/ORM-Prisma%207-2D3748.svg)](https://www.prisma.io/)
[![Database](https://img.shields.io/badge/Database-Supabase%20PostgreSQL-3FCF8E.svg)](https://supabase.com/database)

**SmritiCare** is a mobile cognitive-care and memory-support platform engineered to support individuals experiencing cognitive decline, dementia, or Alzheimer's disease, alongside their family members and professional caregivers. Built with an **offline-first** architecture, culturally resonant cognitive stimulation games, voice assistance, emergency distress triggers, and synchronized caregiver monitoring, SmritiCare ensures continuous care continuity even in remote and low-connectivity environments.

---

## 🏗️ System Architecture

```mermaid
flowchart TD
    subgraph MobileClient["Mobile Application (React Native CLI 0.86.3)"]
        UI["UI Layer (Patient & Caregiver Screens)"]
        NetMon["Network Monitor (@react-native-community/netinfo)"]
        SyncMgr["Sync Manager"]
        
        subgraph LocalStore["Local Persistence Layer"]
            SQLite[("Local SQLite Database (react-native-nitro-sqlite)")]
            AsyncStorage[("AsyncStorage Fallback")]
            SyncQ[("Sync Queue (Pending Mutations)")]
        end
        
        UI --> LocalStore
        UI --> SyncMgr
        NetMon --> SyncMgr
        SyncMgr --> SyncQ
    end

    subgraph BackendAPI["Backend Services (Node.js & Express 5)"]
        AuthMiddleware["JWT Authentication Middleware"]
        UploadMulter["Media Handler (Multer)"]
        
        subgraph Controllers["API Controllers & Routes"]
            AuthRoutes["/api/auth (Login / Register / Profile)"]
            CaregiverRoutes["/api/caregiver-connections"]
            TaskRoutes["/api/tasks (Schedule & Reminders)"]
            MemoryRoutes["/api/memories (Diary & Audio/Images)"]
            GameRoutes["/api/games (Results & Scores)"]
            AlertRoutes["/api/alerts (Status & Triggers)"]
            SyncRoutes["/api/sync (Push & Pull Delta Engine)"]
            LocRoutes["/api/location (Patient GPS Tracking)"]
        end
    end

    subgraph DatabaseLayer["Data Persistence"]
        PrismaAdapter["Prisma PostgreSQL Client Adapter"]
        PostgreSQL[("Supabase PostgreSQL")]
    end

    SyncMgr -- "REST / JSON (JWT Bearer)" --> AuthMiddleware
    AuthMiddleware --> Controllers
    UploadMulter --> Controllers
    Controllers --> PrismaAdapter
    PrismaAdapter --> PostgreSQL
```

---

## 🌟 Core Features

### 👤 Patient Experience & Assistance
- **Cultural & Cognitive Stimulation**: 10 interactive cognitive games targeting working memory, semantic association, visual discrimination, and auditory recognition.
- **Memory Diary ("Smriti Path")**: Multi-modal memory log supporting text notes, image attachments, and voice recordings.
- **Daily Schedule & Medication Reminders**: Visual and audio-enabled schedule tracking tasks, doctor appointments, hydration, and medications.
- **Voice Assistant**: Speech-recognition-powered voice assistant for hands-free navigation and memory queries.
- **One-Touch Emergency Assistance ("Medical Help")**: Instant SOS dispatcher triggering local alarms, notifying designated caregivers, and dialing emergency contacts.
- **Family Speed Dial**: Simplified photo-driven dialer allowing quick contact with loved ones.
- **Cognitive Scoreboard**: Transparent, non-stressful visualization of cognitive metrics, accuracy, and engagement streaks.
- **Accessibility Customization**: Configurable high-contrast text sizing and localized English/regional language preferences.

### 🛡️ Caregiver Oversight & Coordination
- **Caregiver Dashboard**: Real-time snapshot of patient activity, upcoming tasks, cognitive game scores, and battery status.
- **Secure Code Connection**: Link patients and caregivers via secure, single-use 6-character invitation codes (`CaregiverInvite`).
- **Remote Task Management**: Caregivers can assign, schedule, modify, or verify patient medication and daily care routines.
- **Proactive Alerts & Health Monitoring**: Automatic alerts for missed tasks, low patient device battery, and emergency calls.
- **GPS Location Tracking**: Real-time GPS location sharing and accuracy monitoring for patient safety.
- **Progress Analytics**: Longitudinal cognitive charts tracking memory, attention, reaction time, and play frequency.

### 📴 Offline-First Resilience
- **Dual-Layer Local Database**: Embedded `react-native-nitro-sqlite` engine with an `AsyncStorage` fallback when the native SQLite driver is unavailable.
- **Zero-Drop Offline Mutation Queue**: All games played, tasks created, and profile edits made offline are recorded in a local SQLite `sync_queue`.
- **Automatic Reconnection Sync**: Network status listener automatically triggers bidirectional sync (`/api/sync/push` and `/api/sync/pull`) when connectivity is restored.

---

## 🧠 Cognitive Games

SmritiCare features 10 cognitive stimulation games tailored with familiar cultural contexts (food, festivals, traditional attire) to reduce anxiety and promote recall in geriatric and memory-care patients.

| Game | Cognitive Domain | Mechanic & Gameplay | Status |
| :--- | :--- | :--- | :--- |
| **Guess the Food** | Semantic Memory & Cultural Recall | Identify popular traditional dishes from visual clues with hint support and multi-level difficulty. | `Available` |
| **Traditional Dress Match** | Pattern Matching & Cultural Association | Connect regional attires and textile patterns to their cultural origins. | `Available` |
| **Festival Memory** | Episodic Memory & Recognition | Match festive celebration elements, symbols, and artifacts. | `Available` |
| **What Belongs Together?** | Conceptual & Category Association | Group related everyday objects and contextual pairs (e.g., lock & key, tea & cup). | `Available` |
| **Spot the Difference** | Visual Discrimination & Attention | Find subtle visual differences between two side-by-side scenes under adaptive time limits. | `Available` |
| **Odd One Out** | Analytical Reasoning & Categorization | Identify the anomalous object from a grid of categorical items. | `Available` |
| **Color Sequence** | Working Memory & Sequential Processing | Memorize and reproduce expanding color and pattern flash sequences. | `Available` |
| **Sound Games** | Auditory Discrimination & Processing | Listen to environmental sounds, birds, and instruments using `react-native-nitro-sound` and pick the matching source. | `Available` |
| **What is Missing?** | Short-Term Visual Recall | Observe an array of items, identify which item disappears after a brief flash interval. | `Available` |
| **Memory Match** | Visuospatial Working Memory | Classic grid-based card flip game matching matching pairs with minimal moves. | `Available` |

---

## 🎯 Game System Architecture

Every cognitive activity in SmritiCare adheres to an integrated evaluation loop:

1. **Multi-Tiered Difficulty**: Adaptive difficulty levels (Easy, Medium, Hard) that adjust item counts, grid dimensions, and hint frequency.
2. **Standardized Metrics Engine**:
   - **Score Calculation**: Accuracy-weighted scoring combining completion time, hints utilized, and error count.
   - **Domain Breakdown**: Outputs estimated ratings for **Memory**, **Attention**, and **Reaction Speed**.
3. **Local & Cloud Record Persistence**:
   - Scores are immediately recorded to the local SQLite database (`local_game_results` and `local_cognitive_scores`).
   - If connected, results asynchronously update the backend Prisma `GameResult` and `CognitiveScore` models.
   - If offline, results are queued and synched automatically upon network recovery.

---

## 👥 Patient & Caregiver Workflow

```mermaid
sequenceDiagram
    autonumber
    actor Patient as Patient (App)
    actor Caregiver as Caregiver (App / Dashboard)
    participant Backend as Express Backend
    participant DB as Supabase PostgreSQL Database

    Note over Caregiver,Backend: 1. Connection Establishment
    Caregiver->>Backend: POST /api/caregiver-connections/create-code
    Backend->>DB: Create CaregiverInvite (6-character code)
    Backend-->>Caregiver: Return Invite Code (e.g., "SC-9482")
    Patient->>Backend: POST /api/caregiver-connections/link-patient (Code)
    Backend->>DB: Link CaregiverPatient relation & mark invite used
    Backend-->>Patient: Connection Confirmed

    Note over Patient,Caregiver: 2. Real-Time Care & Remote Monitoring
    Caregiver->>Backend: POST /api/tasks (Assign Medication / Appointment)
    Backend->>DB: Insert Task
    Patient->>Backend: GET /api/tasks (or via Sync Pull)
    Patient->>Backend: PATCH /api/tasks/:id (Mark Completed)
    Backend->>DB: Update Task status
    Backend->>DB: Create Alert (Task Completed / Missed)
    Caregiver->>Backend: GET /api/alerts
    Backend-->>Caregiver: Display Active Alert

    Note over Patient,Caregiver: 3. Cognitive Progress & Safety
    Patient->>Backend: POST /api/games/result (Score, Duration, Domain Ratings)
    Patient->>Backend: POST /api/location (GPS Latitude, Longitude, Accuracy)
    Caregiver->>Backend: GET /api/caregiver-connections/patients/:id/progress
    Backend-->>Caregiver: Return Progress Trends & Live Location
```

---

## 📴 Offline-First & Sync Engine

SmritiCare guarantees that core patient interactions never fail due to network drops:

- **Local Storage (`src/database/sqlite.ts`)**:
  - Automatically initializes SQLite tables on native platforms: `local_user_profile`, `local_tasks`, `local_memories`, `local_game_results`, `local_cognitive_scores`, `local_alerts`, `sync_queue`.
  - Transparent fallback to `@react-native-async-storage/async-storage` when SQLite binary drivers are unavailable in specific web/test targets.
- **Sync Queue Strategy (`src/database/repositories/syncQueueRepository.ts`)**:
  - Offline operations produce atomic queue entries: `{ endpoint, method, payload, timestamp, status }`.
- **Sync Protocol (`src/services/syncManager.ts`)**:
  - **Push**: Flushes pending queue actions to `POST /api/sync/push`.
  - **Pull**: Fetches updated tasks, alerts, and caregiver profile changes via `GET /api/sync/pull?lastSyncTimestamp=...`.
  - **Network State Listener**: Driven by `@react-native-community/netinfo` to initiate synchronization automatically upon reconnection.

---

## 📡 Backend API Reference

The Express backend exposes RESTful endpoints secured by JSON Web Tokens (`Authorization: Bearer <token>`):

### Authentication & Profiles (`/api/auth`)
- `POST /api/auth/signup` — Register a new Patient or Caregiver.
- `POST /api/auth/login` — Authenticate and receive JWT access token.
- `GET /api/auth/me` — Retrieve authenticated user profile and settings.
- `PUT /api/auth/profile` — Update medical notes, language, emergency details, and text size.
- `POST /api/auth/profile-image` — Upload profile avatar via Multer.

### Caregiver Connections (`/api/caregiver-connections`)
- `POST /api/caregiver-connections/create-code` — Generate 6-character connection code.
- `POST /api/caregiver-connections/link-patient` — Link patient account using connection code.
- `GET /api/caregiver-connections/my-patients` — List all connected patients.
- `GET /api/caregiver-connections/patients/:patientId/progress` — Fetch cognitive history & stats for a specific patient.

### Tasks & Reminders (`/api/tasks`)
- `GET /api/tasks` — List scheduled tasks and medication reminders.
- `POST /api/tasks` — Create task (Patient or Caregiver).
- `PATCH /api/tasks/:id` — Update completion status or schedule.
- `DELETE /api/tasks/:id` — Remove scheduled task.

### Memories & Multimedia (`/api/memories`)
- `GET /api/memories` — Retrieve memory diary entries.
- `POST /api/memories` — Create memory entry.
- `POST /api/memories/upload` — Upload attached audio recordings or photos.
- `DELETE /api/memories/:id` — Delete memory entry.

### Games & Cognitive Scores (`/api/games`)
- `POST /api/games/result` — Record raw game session outcome.
- `POST /api/games/cognitive-score` — Record consolidated cognitive score and domain metrics.
- `GET /api/games/patient/:patientId/summary` — Retrieve aggregated performance summary.

### Alerts & Emergency (`/api/alerts`, `/api/emergency-contacts`, `/api/location`)
- `GET /api/alerts` — Fetch caregiver notifications (Missed medication, SOS triggers, low battery).
- `PATCH /api/alerts/:id/status` — Acknowledge or resolve alert (`ACTIVE`, `ACKNOWLEDGED`, `RESOLVED`).
- `GET|POST|DELETE /api/emergency-contacts` — Manage trusted emergency phone contacts.
- `POST /api/location` & `GET /api/location/:patientId` — Publish and query patient GPS coordinates.

### Synchronization (`/api/sync`)
- `POST /api/sync/push` — Ingest offline-generated mutation batches.
- `GET /api/sync/pull` — Delta sync retrieving server-side changes since timestamp.

---

## 🛠️ Technology Stack

| Layer | Technology | Description |
| :--- | :--- | :--- |
| **Mobile Client** | [React Native CLI](https://reactnative.dev/) (React Native 0.86.3, React 19) | Native Android application |
| **Language** | [TypeScript](https://www.typescriptlang.org/) | Type-safe architecture across frontend and backend |
| **Local Storage** | `react-native-nitro-sqlite` & `@react-native-async-storage` | Embedded client-side SQL database with AsyncStorage fallback |
| **Device Hardware** | `react-native-nitro-sound`, `react-native-geolocation-service`, `@react-native-voice/voice`, `@notifee/react-native` | Native audio playback, GPS telemetry, speech recognition, and local notifications |
| **Backend Framework**| [Express 5](https://expressjs.com/) on [Node.js](https://nodejs.org/) | REST API server with JWT authentication and middleware routing |
| **Database & ORM** | [Prisma 7](https://www.prisma.io/) with `@prisma/adapter-pg` | Type-safe ORM connecting to Supabase PostgreSQL |
| **Cloud Hosting** | AWS EC2, Supabase PostgreSQL, and private S3 | API hosting and private media storage; configure HTTPS before production use |

---

## 📂 Project Directory Structure

```text
SmritiCare/
├── App.tsx                     # Root application coordinator & screen routing
├── app.json                    # Legacy Expo/EAS metadata; the app currently uses React Native CLI
├── package.json                # Mobile application dependencies
├── tsconfig.json               # TypeScript configuration
├── assets/                     # Application icons, splash screens, and media
│
├── src/                        # Frontend source code
│   ├── components/             # Reusable UI components & headers
│   ├── constants/              # Application constants & theme tokens
│   ├── database/               # Local persistence layer
│   │   ├── sqlite.ts           # SQLite database initialization & migrations
│   │   ├── schema.ts           # Local SQL schema definitions
│   │   └── repositories/       # Data access objects (tasks, games, profile, sync)
│   ├── screens/                # User interface screens
│   │   ├── auth/               # Login, Signup, Role Selection screens
│   │   ├── caregiver/          # Dashboard, Alerts, Progress, Reminders screens
│   │   ├── games/              # 10 Cognitive stimulation game screens
│   │   ├── home/               # Home, Voice Assistant, Family Speed Dial screens
│   │   ├── medical/            # Medical Help & SOS trigger screens
│   │   ├── memories/           # Memory Diary screens
│   │   ├── patients/           # Patient dashboard screens
│   │   ├── profile/            # User profile & accessibility settings screens
│   │   └── reminders/          # Schedule & task list screens
│   ├── services/               # API clients, network monitor, sync manager, notifications
│   ├── theme/                  # Color palettes, typography, and spacing
│   └── utils/                  # Helper formatting and calculation utilities
│
└── backend/                    # Backend server source code
    ├── package.json            # Backend Node.js dependencies
    ├── prisma/
    │   └── schema.prisma       # Prisma data models & relation definitions
    ├── src/
    │   ├── app.ts              # Express application setup & middleware
    │   ├── server.ts           # Server entry point & listener
    │   ├── config/             # Database connection & environment configuration
    │   ├── controllers/        # Request handlers (Auth, Tasks, Games, Caregiver, etc.)
    │   ├── middleware/         # Auth verification & error handling
    │   ├── routes/             # REST route definitions
    │   └── services/           # Backend business logic & sync processors
    └── uploads/                # Uploaded memory photos and profile avatars
```

---

## 🚀 Getting Started

### Prerequisites
- **Node.js** (v22.11.0 or newer; see `package.json`)
- **npm**
- **Android Studio**, Android SDK, and an Android emulator or USB-debug-enabled device
- **Supabase** project with a PostgreSQL database.

---

### 1. Backend Setup

1. Navigate to the backend directory:
   ```bash
   cd backend
   ```

2. Install dependencies:
   ```bash
   npm ci
   ```

3. Configure Environment Variables:
   Create a `.env` file in the `backend/` root:
   ```env
   PORT=5000
   JWT_SECRET=your_jwt_secret_key_here
   DATABASE_URL=postgresql://postgres.<project-ref>:<database-password>@<session-pooler-host>:5432/postgres
   DIRECT_URL=postgresql://postgres.<project-ref>:<database-password>@<session-pooler-host>:5432/postgres
   ```

4. Link Prisma to the schema already created in the Supabase project and generate the client:
   ```bash
   npx prisma migrate resolve --applied 20261202000100_initial_schema
   npx prisma migrate deploy
   npx prisma generate
   ```
   The first command is a one-time baseline step because the initial schema was applied through Supabase. Copy both connection strings from your Supabase project's **Connect** panel. `DATABASE_URL` is used by the backend; `DIRECT_URL` is used by Prisma CLI migrations and may use the same session-pooler URL.

5. Start the backend development server:
   ```bash
   npm run dev
   ```
   The backend server will run at `http://localhost:5000` (Healthcheck: `http://localhost:5000/api/health`).

---

### 2. Android App Setup

1. From the project root, install mobile dependencies:
   ```bash
   npm ci
   ```

2. Start the Metro development server:
   ```bash
   npm start
   ```

3. In a second terminal, launch on an Android emulator or connected device:
   ```bash
   npm run android
   ```

The development API URL is `http://10.0.2.2:5000` for the Android emulator. A physical Android device needs the computer's LAN IP in `src/constants/api.ts`. This repository currently has no Expo Go or web target. iOS requires a macOS build environment and an iOS native project.

---

## 🚦 Feature Status & Roadmap

| Feature Area | Status | Notes |
| :--- | :--- | :--- |
| **Patient Authentication & JWT Sessions** | ✅ `Completed` | Secure signup/login with local session retention |
| **10 Cognitive Games** | ✅ `Completed` | All 10 games fully playable with scoring & offline saving |
| **Caregiver Code Pairing** | ✅ `Completed` | Secure 6-character connection code exchange |
| **Caregiver Alerts & Task Delegation** | ✅ `Completed` | Remote task creation, status updates, and alert triggers |
| **Offline SQLite Persistence & Sync Queue** | ✅ `Completed` | Queueing offline mutations with automatic delta push/pull |
| **Voice Assistant Navigation** | ✅ `Completed` | Voice command parsing via `@react-native-voice/voice` |
| **Emergency Help & Speed Dial** | ✅ `Completed` | SOS dispatcher and family contact dialer |
| **GPS Location Telemetry** | ✅ `Completed` | Patient coordinate publishing and caregiver map tracking |
| **Geofencing Safe Zones** | ⏳ `In Development` | Configurable geofencing perimeter alerts for caregivers |
| **AI Memory Storybook Generation** | 📅 `Planned` | Automated memory recap stories using generative AI |
| **Wearable Heart Rate & Sleep Integration** | 📅 `Planned` | Integration with Google Health Connect & Apple HealthKit |

---

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
