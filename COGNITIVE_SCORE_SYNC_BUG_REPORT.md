# Cognitive Score Synchronization Bug Report

**Status:** Code-level failure fixed and automated-test verified. **Production data synchronization remains NOT TESTED.**

## Root cause

The caregiver screen reads the selected patient's saved records from:

- `GET /api/games/patient/:patientId/cognitive-scores`
- `GET /api/games/patient/:patientId/results`

The local backend mounts these routes under `/api/games`, authenticates them, checks the caregiver role, active caregiver-patient link and patient consent, then filters database reads by the selected `patientId`. Game results and cognitive-score records are separate models and remain separate in the UI.

The screen also requested caregiver assessments and audit history in the same all-or-nothing load. It parsed all four responses directly with `.json()` before storing any score or game data. If an assessment/audit route is absent on an older deployed backend, an HTML 404 causes the observed `JSON Parse error: Unexpected character: <`; the exception prevents the valid game and score responses from being displayed. The local source contains the new caregiver ecosystem routes, while earlier project reports say the corresponding backend/schema migration and deployment are still pending. The live route response could not be confirmed in this run because this computer could not resolve the API host.

There was a second synchronization race: game screens started asynchronous SQLite writes and immediately triggered queue sync. The sync could read the queue before those rows were inserted, leaving patient-visible local scores absent from the server that the caregiver reads.

## Fixes implemented

- Added HTTP/content-type-aware JSON handling with clear messages for expired login, denied access, missing routes, server errors, HTML responses and malformed JSON.
- Loaded game results, cognitive scores, assessments and audit history independently. An unavailable optional assessment endpoint no longer suppresses patient game data.
- Updated all 10 game completion flows to await local score/result writes before triggering synchronization.
- Made the sync manager request a follow-up pass when a sync is already running as new game records are queued.
- Added backend service tests proving patient-ID filtering, connection authorization and separation between game results and cognitive scores.

## Files changed

- `src/screens/caregiver/CognitiveProgressScreen.tsx`
- `src/screens/games/{BelongsTogether,ColorSequence,FestivalMemory,GuessFood,MemoryMatch,OddOneOut,SoundGames,SpotDifference,TraditionalDress,WhatIsMissing}Screen.tsx`
- `src/services/apiResponse.ts`
- `src/services/caregiverCognitiveApi.ts`
- `src/services/gameCompletion.ts`
- `src/services/offlineApi.ts`
- `src/services/syncManager.ts`
- `backend/package.json`
- `backend/tests/gameCaregiverResults.test.cjs`
- Related mobile unit tests under `src/services/__tests__/`

## Verification

- Backend build and full `npm test`: **PASSED**, including new caregiver game-result authorization tests.
- Mobile TypeScript: **PASSED**.
- Mobile Jest: **PASSED**, 5 suites / 13 tests, including HTML 404 handling, independent data loading and save-before-sync behavior.
- Android release Kotlin compilation: **PASSED**.
- Production database rows and caregiver account flow: **NOT TESTED**; no production data was read or modified.
- Production API health/route response: **NOT VERIFIED**; DNS lookup failed from this computer.
- Production migration/backend deployment: **NOT PERFORMED**.

## Remaining deployment requirement

Deploy the matching backend code only after the approved additive database migration is applied through the project's controlled deployment process. Until then, assessment/audit features may report that the API is unavailable; game results now remain independently visible if their existing routes return valid JSON. Retry the live caregiver flow after the API hostname is reachable.
