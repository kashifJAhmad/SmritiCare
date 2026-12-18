# SmritiCare Medical Upload 413 Investigation

**Date:** 2026-12-18
**Scope:** Android request handling and local backend upload parsing. No production upload, deployment, database access, AWS access, migration, or device installation was performed.

## Findings

### Confirmed client defect

The medical upload uses `POST /api/medical/documents/upload`. `medicalApi.uploadDocument()` builds `FormData`, appends the file as `{ uri, name, type }`, and calls the shared authenticated request helper. The helper adds `Authorization: Bearer …`; the route is not the sign-in route. Before this fix, it did not set `Content-Type` for a `FormData` body and did not set `Content-Length`, which is correct for React Native fetch because the runtime must create the multipart boundary.

The displayed text, **“The sign-in request was rejected (413),”** was caused by a shared fallback message in `src/services/auth.ts`. It described arbitrary HTTP failures as sign-in failures. This is a confirmed frontend error-reporting bug, not evidence that upload was routed through authentication. The prior 404 being shown as authentication-related can be explained by the same generic error mapping, but its production route/source is also unverified. The client also parsed only JSON, so an HTML response could hide useful status context.

### Production 413 source: NOT VERIFIED

Available evidence does not identify which production component returned the phone's 413. The health endpoint confirms reachability only; the supplied Logcat does not contain the upload response, headers, or server/proxy logs. Therefore, this report does **not** attribute the observed production response to Nginx, Express, Multer, or another proxy.

The checked-in Express route is mounted at `/api/medical/documents/upload`, after router-wide JWT authentication. The local Multer configuration allows one file up to 20 MiB and accepts PDF, JPEG, and PNG. The service independently enforces the same 20 MiB limit, validates MIME type, checks medical upload authorization before S3, and persists metadata only after the storage call.

The checked-in Nginx template specifies `client_max_body_size 30m`; this is a repository template, **not proof of the active production configuration**. If the deployed backend is using the shown code and an upload is no more than 20 MiB, the supplied local evidence does not explain the phone's 413. The active limit, deployed route/version, selected file size, and response headers remain unknown.

## Changes implemented

- The mobile request helper now distinguishes login failures from API failures and gives separate messages for 401, 403, 404, 413, 415, 5xx, timeout, network, and unreadable responses.
- Multipart requests defensively remove any supplied `Content-Type` and `Content-Length`, so fetch supplies the correct boundary and transport length.
- The helper records method, path (without query parameters), status, content type, and available server/proxy identification headers. Error body diagnostics are restricted to safe `success`/`code` fields; arbitrary HTML and free-text body content are omitted to avoid recording credentials, patient details, or document data.
- Medical upload failure logging includes status, method, endpoint, content type, response source header, sanitized body summary, file byte size, MIME type, and error code. It does not log auth tokens, file names, metadata, or document contents.
- Backend multipart parsing now returns JSON 413 for a file over the existing 20 MiB limit and JSON 415 for unsupported MIME types. Other Multer parsing failures return a generic JSON 400. The limit was not increased, and authentication still runs before the parser.
- Tests were added or extended for authenticated multipart request construction, missing mobile token, HTTP error mapping, synthetic valid/invalid/expired JWTs, parser error statuses, valid PDF/JPEG/PNG mock uploads, authorization before mocked S3, mocked S3 failure, and database persistence failure.

## Files changed

- `src/services/auth.ts`
- `src/screens/medical/MedicalHelpScreen.tsx`
- `src/services/__tests__/auth.test.ts`
- `backend/src/routes/medical.routes.ts`
- `backend/src/middleware/medicalUploadError.middleware.ts`
- `backend/tests/medicalUploadError.test.cjs`
- `backend/tests/medicalUploadAuth.test.cjs`
- `backend/tests/medicalDocumentUpload.test.cjs`
- `backend/package.json`

No files under `web/` were modified.

## Verification performed

- `npx tsc --noEmit` — **PASSED**.
- `npx jest --runInBand` — **PASSED**, 10 suites and 49 tests.
- `npm test` in `backend/` — **PASSED**; the script rebuilt the backend and ran the full suite, including the new upload auth and parser tests.
- `node tests/medicalUploadError.test.cjs` — **PASSED**, 7 assertions; mocked parser errors only.
- `git diff --check` — **PASSED**.
- Backend build — **PASSED** through `npm test` (`prisma generate && tsc`).

The upload flow tests use mocked storage/database services and synthetic JWTs. They do not verify real S3, production HTTP behavior, or an Android device.

## Root cause status

- **Confirmed:** The misleading “sign-in request” wording came from the mobile shared HTTP error fallback.
- **Confirmed:** The mobile code targets the correct medical upload endpoint and attaches bearer authentication; its multipart body does not require a manually set boundary.
- **Confirmed locally:** Express has a 20 MiB file limit and a matching service limit; unsupported multipart MIME types previously could be silently filtered and then reported as a generic service error.
- **Not verified:** Which component returned the reported production HTTP 413, whether the request reached Express, and whether the phone's selected file exceeded the active production limit.

## Production follow-up needed

No production change is recommended or applied based on current evidence. To identify the production source, retry once with a build containing these diagnostics and capture the `[MedicalUpload] Request failed` entry from Logcat. It records response status, method/path, content type, and a safe `Server`/`Via`/`X-Powered-By` header when present. Correlate its timestamp with existing Nginx access/error logs and PM2 application logs; do not log the Authorization header or multipart contents. Check the actual selected file size against the app's displayed size. If logs show no Express request, investigate the active proxy/CDN route and limits; if Express logs show Multer's upload limit error, decide whether a limit change is appropriate separately. Any production Nginx/backend configuration change requires separate approval.

## Rebuild and device test instructions

Run these PowerShell commands from the repository to preserve existing APKs, produce a uniquely named copy, and check its certificate before any installation. The default Gradle release output is first copied to the timestamped backup and moved out of its output slot so Gradle does not overwrite an existing APK there.

```powershell
Set-Location D:\GitHub\SmritiCare
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backup = Join-Path (Get-Location) "release-artifacts\apk-backup-before-medical-413-$stamp"
New-Item -ItemType Directory -Path $backup -Force | Out-Null
$roots = @('android\app\build\outputs', 'release-artifacts') | Where-Object { Test-Path $_ }
Get-ChildItem -Path $roots -Filter '*.apk' -File -Recurse | ForEach-Object {
  $relative = $_.FullName.Substring((Get-Location).Path.Length).TrimStart('\') -replace '[\\/:*?"<>|]', '_'
  Copy-Item -LiteralPath $_.FullName -Destination (Join-Path $backup $relative) -ErrorAction Stop
}
Get-ChildItem -Path $backup -Filter '*.apk' -File | Get-FileHash -Algorithm SHA256
$defaultOutput = 'android\app\build\outputs\apk\release\app-release.apk'
if (Test-Path $defaultOutput) {
  Move-Item -LiteralPath $defaultOutput -Destination (Join-Path $backup 'previous-app-release.apk') -ErrorAction Stop
}

Push-Location android
try { .\gradlew.bat :app:assembleRelease } finally { Pop-Location }

$built = 'android\app\build\outputs\apk\release\app-release.apk'
$newApk = 'release-artifacts\SmritiCare_MedicalHelp_413_Fix_20261218.apk'
if (-not (Test-Path $built)) { throw 'Release APK was not produced.' }
if (Test-Path $newApk) { throw 'Target APK already exists; choose a new filename.' }
Copy-Item -LiteralPath $built -Destination $newApk -ErrorAction Stop
Get-FileHash -LiteralPath $newApk -Algorithm SHA256

$buildTools = Get-ChildItem "$env:LOCALAPPDATA\Android\Sdk\build-tools" -Directory |
  Sort-Object Name -Descending | Select-Object -First 1
& (Join-Path $buildTools.FullName 'apksigner.bat') verify --print-certs $newApk
```

Check the package name and version with the installed Android SDK's `aapt dump badging` command. Compare the printed APK certificate SHA-256 with the currently installed SmritiCare certificate first. If the signing certificate does not match, stop and do not install. Do not install a debug-signed APK over a differently signed release install.

After certificate compatibility is established, the in-place update command is `adb install -r .\release-artifacts\SmritiCare_MedicalHelp_413_Fix_20261218.apk`; do not use `adb uninstall` or clear app data. Reproduce the upload once with a non-production test account/document only if the backend environment is explicitly an isolated test environment. Production test uploads were not performed in this task.

## Remaining issues

The actual production 413 emitter remains **BLOCKED / NOT VERIFIED** until response headers or server-side logs are collected from the failing upload. This work fixes the client diagnosis and local Express response behavior but cannot prove that the phone's upload now succeeds against production. No APK was built, installed, or physically tested.
