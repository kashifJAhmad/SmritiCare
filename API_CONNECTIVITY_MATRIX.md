# SmritiCare API Connectivity Matrix

## Scope and test conditions

Routes below are taken from the backend's mounted Express routers. “JWT” means `Authorization: Bearer <token>`. The production API was not reachable from this audit environment: resolving `smriticare-api.duckdns.org` returned “Access is denied” before an HTTP request could be made. Consequently, route matches below are source-code inspection, not live connectivity claims. Earlier production health, registration, login, and profile tests are user-reported history and were not independently repeated here. No production records were created or modified.

| Feature | Endpoint(s) and method(s) | Auth | Contract / response observed in source | Mobile integration | Test result |
|---|---|---|---|---|---|
| Health | `GET /api/health`; `GET /api/health/ready` | No | Liveness returns `{success,message}`; readiness executes `SELECT 1` and returns ready or 503 | Not used as an app feature | Public recheck NOT TESTED (DNS denied); source inspected |
| Registration | `POST /api/auth/signup` | No | JSON requires `fullName`, `email`, `password`; optional role/age/language; returns 201 with `{token,user}` | Mobile auth uses the shared Express JWT flow | User previously reported live success; no new account created; live recheck NOT TESTED |
| Login | `POST /api/auth/login` | No | JSON `email`, `password`, optional role; returns `{token,user}`; invalid credentials 401 | Mobile auth uses the shared Express JWT flow | User previously reported live success; no credentials supplied for a new test; live recheck NOT TESTED |
| Session/profile | `GET /api/auth/me`; `PUT /api/auth/me` | JWT | GET returns `{success,user}`; PUT accepts profile fields and returns updated user | Profile service reads/updates current profile; logout clears local token rather than calling a backend logout route | Source contract matched; live read/update NOT TESTED |
| Profile image | `POST /api/auth/profile-image` | JWT | Multipart field `image`; JPEG/PNG/WEBP, max 5 MB; returns persisted private S3-backed image URL | Profile and caregiver profile upload use this route | Backend unit suite PASS; production S3 upload/retrieval NOT TESTED |
| Caregiver connection | `GET /api/caregiver-connections/patient-code`; `POST /connect-patient`; `POST /invite`; `POST /connect`; `GET /patients`; `GET /caregiver`; `DELETE /:id` | JWT | `connect-patient` body contains `patientCode`; `connect` contains `code`; reads return connection/patient data | Patient profile and caregiver screens call patient-code, caregiver, connect-patient, patients, and delete routes; no mobile caller found for `/invite` in the source search | Source routes inspected; live tests NOT TESTED |
| Patient tasks | `GET, POST /api/tasks`; `GET, PUT, DELETE /api/tasks/:id`; `PATCH /api/tasks/:id/complete` | JWT | Task body includes title, schedule/category/description/reminder fields; responses use task or tasks records | Schedule loads from API and uses local queue/sync for offline mutations | Backend source/build inspected; live CRUD NOT TESTED |
| Caregiver tasks | `GET, POST /api/tasks/patient/:patientId`; `PUT /api/tasks/patient/:patientId/:taskId`; `PATCH /api/tasks/patient/:patientId/:taskId/complete`; `DELETE /api/tasks/patient/:patientId/:taskId` | JWT + caregiver authorization | Same task fields; patient ID and task ID are route parameters | Caregiver task screen calls patient-scoped task routes | Live tests NOT TESTED |
| Emergency contacts | `GET, POST /api/emergency-contacts`; `GET, PUT, DELETE /api/emergency-contacts/:id` | JWT | Contact CRUD; mobile sends contact fields from the contact form | Profile and Call Family screens call the contact routes | Live tests NOT TESTED |
| Text memories | `GET /api/memories`; `GET /api/memories/:id`; `GET /api/memories/patient/:patientId`; `POST /api/memories`; `PUT, DELETE /api/memories/:id` | JWT | Memory title/description/category and record data; responses serialize media references | Memory screen reads/creates through the memory routes; queued changes may sync offline | Backend source inspected; live reads/writes NOT TESTED |
| Photo/voice memories | `POST /api/memories/upload` | JWT | Multipart file field `file`, title, type (`photo` or `voice`), optional description/category; max 25 MB; S3 object key stored and signed URL returned | Memory screen sends multipart uploads | Backend tests cover storage safety, not production S3 upload; live NOT TESTED |
| Patient location | `PUT /api/location`; `DELETE /api/location` | JWT | PUT body `{latitude,longitude,accuracy}`; DELETE removes stored location | Patient profile calls both after consent is enabled/disabled | Live NOT TESTED; no coordinates sent |
| Caregiver location | `GET /api/location/patient/:patientId` | JWT + caregiver access check | Returns authorized patient location or controlled error | Caregiver dashboard requests connected patient location | Live NOT TESTED |
| Game results | `POST /api/games/result`; `GET /api/games/results`; `GET /api/games/patient/:patientId/results` | JWT + caregiver authorization on patient route | Submit body includes score and optional game ID/name, duration, playedAt; reads return results | No direct mobile `/api/games` caller found; local game data uses sync queue where supported | Backend route exists; live NOT TESTED |
| Cognitive scores | `POST /api/games/cognitive-score`; `GET /api/games/cognitive-scores`; `GET /api/games/patient/:patientId/cognitive-scores` | JWT + caregiver authorization on patient route | Submit body includes score and optional memory/attention/reaction/recordedAt; reads return scores | No direct mobile `/api/games` caller found; sync route supports score entities | Backend route exists; live NOT TESTED |
| Offline sync | `POST /api/sync/push`; `GET /api/sync/pull` | JWT | Push accepts `{items:[...]}`; pull accepts `since`; result contains per-item success/error | `src/services/syncManager.ts` attaches JWT and invokes both paths | Source integration inspected; live sync NOT TESTED |
| Alerts | `GET, POST /api/alerts`; `POST /api/alerts/:id/acknowledge`; `POST /api/alerts/:id/resolve` | JWT | Read returns alerts; create requires alert fields; acknowledge/resolve return updated alert | Caregiver alerts screen reads and updates alert status | Live reads/updates NOT TESTED |

## Gaps found

- The caregiver profile screen calls `PUT /api/auth/change-password`, but the backend auth router has no such route. That operation will return 404 until implemented on the backend; this audit did not add an endpoint.
- `/api/games` has no game-catalog GET route. Results and cognitive-score routes exist, but the mobile source search found no direct caller to those routes.
- There is no mounted emergency/SOS delivery API. Emergency-contact CRUD exists; the presence of an emergency button does not prove that a caregiver alert or emergency-service dispatch is delivered.
- Logout/session handling is client-side token clearing; the backend does not expose a logout/revocation route.
- The backend has empty/unmounted user/emergency route modules; they do not add API paths.

## Automated checks

- Backend build and test suite: PASS. Includes storage ownership/signing, profile upload validation/authentication, profile sync handling, and exact allowed-origin CORS preflight tests.
- Public health/readiness, live CORS OPTIONS, invalid signup validation, authenticated profile and feature routes: NOT TESTED from this environment because DNS resolution was denied before HTTP. No credentials were available/used.
