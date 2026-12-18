# SmritiCare Medical Upload Production Fix Report

**Updated:** 2026-12-18
**Project:** SmritiCare
**Production API:** `https://smriticare-api.duckdns.org`
**Production deployment:** Not performed; this execution environment has no AWS credentials or SSM session.

## Summary

The Android app sends a multipart `POST /api/medical/documents/upload` request with a bearer token and a `file` part. Its authenticated fetch helper removes explicit multipart `Content-Type`/`Content-Length` headers, allowing React Native/fetch to set the multipart boundary. The backend source mounts the authenticated medical router at `/api/medical`, parses one in-memory `file` with a 20 MiB limit, validates PDF/JPEG/PNG, authorizes before storage, uploads to a patient-scoped private S3 key, and writes `patientId` and `uploaderId` separately.

The exact production 404 cause remains **unconfirmed**. This environment could not resolve or reach the production host and could not access EC2/SSM logs. The UI's quoted “Please update the app” message was an incorrect generic client mapping. I corrected it, but a new APK would be needed for the installed device to show the improved message. This change does not itself resolve a server-side 404.

## Confirmed local code defects fixed

1. **HTTP status inference was unsafe.** The medical document controller searched arbitrary error strings for “not found” and translated them to 404. AWS/Prisma errors could therefore be mislabeled as missing routes/items. It now maps explicit typed service errors to their intentional status/code and returns a generic, non-sensitive 500 for unexpected errors.
2. **Upload cleanup was incomplete.** If S3 accepted a put but its response failed, or the database definitively failed to persist metadata, the upload could leave an unreferenced object. The service now deletes only the unique object key generated for that request after an S3 failure or after a database lookup confirms no row exists. If the create response is ambiguous and a row is found, it preserves the referenced object. If the follow-up DB lookup also fails, it preserves the object rather than risking deletion of live data. Cleanup errors are logged without patient IDs or object keys.
3. **Ordinary HTTP 404 wording was misleading.** The mobile client now says the server could not find an API route or record; it no longer instructs users to update the app.

## Authorization and data handling

- JWT identity is provided by existing authentication middleware.
- Patient uploads use the authenticated patient as owner and uploader.
- Caregiver uploads retain the target patient as owner and the caregiver as uploader; the existing connection and `canUploadDocuments` authorization occurs before S3.
- Download URL generation remains behind document ownership and `canDownloadDocuments` checks.
- S3 object keys remain private and patient-scoped; database rows store the key, not a public URL.
- No production uploads, database writes, or S3 operations were attempted in this task.

## Production database evidence

Prior verified Supabase MCP catalog checks showed all 21 Prisma application tables, including `MedicalDocument`, `MedicalAccessGrant`, and `DoctorAppointment`; five medical foreign keys use `ON DELETE RESTRICT`; RLS is enabled on these tables; and the `postgres` database role used by the MCP session has the required medical document/appointment read/write privileges and `BYPASSRLS`.

This only verifies the MCP's `postgres` role. It does **not** establish which effective database role the EC2 PM2 process uses or prove its live connection works. The production schema is present; runtime DB access from EC2 remains unverified.

## Production inspection and deployment blockers

- AWS CLI `sts get-caller-identity` returns `NoCredentials` in this execution environment.
- `aws configure list-profiles` found a `Kashif` profile, but `aws sts get-caller-identity --profile Kashif` failed authentication. No SSM-specific tool/session is attached to this session.
- Production DNS/HTTPS access is unavailable here (`Resolve-DnsName` returned access denied; prior HTTPS attempts reported host resolution failure).
- Consequently PM2 logs, Nginx logs, deployed commit, live POST response/status, effective runtime DB role, EC2 S3 bucket/region settings, and the EC2 instance profile could not be inspected.
- No authenticated production upload, document listing/retrieval, caregiver authorization, or real private S3 verification succeeded in this task; none was attempted without a safe authenticated synthetic account and a production access channel.

The most plausible deployment-level explanation is that GET listing works but the deployed production build does not include the POST upload route, or that an upstream route configuration rejects POST. This remains a hypothesis until the live POST status/body and server logs are available. A database or S3 error is another possibility, but the old controller could disguise arbitrary errors as 404. The newly corrected controller removes that ambiguity only after it is deployed.

## Verification performed

- Backend `npm test`: passed, including build, upload ownership/permission tests, S3/database failure cleanup tests, typed controller error tests, and the complete prior backend suite.
- Mobile `npx tsc --noEmit`: passed.
- Focused mobile auth tests: 12 passed.
- `git diff --check`: passed; only Git line-ending advisory warnings were emitted.
- Re-run during this turn: backend `npm test` passed (includes build and the entire backend suite); mobile `npx tsc --noEmit` passed; focused mobile auth Jest passed (12/12); `git diff --check` passed.
- Production health/API requests: not completed because network name resolution/access failed.
- Production authenticated upload and S3/database verification: not performed.

## Changed files

- `backend/src/services/storage.service.ts` — added ownership-validated medical-object cleanup helper.
- `backend/src/services/medicalDocument.service.ts` — typed errors, explicit authorization/error semantics, safe failure cleanup and ambiguous-commit handling.
- `backend/src/controllers/medicalDocument.controller.ts` — maps typed errors only; no status inference from upstream error text.
- `backend/tests/medicalDocumentUpload.test.cjs` — failure cleanup and ambiguous commit regression coverage.
- `backend/tests/medicalDocumentControllerError.test.cjs` — confirms arbitrary AWS/Prisma text is not misclassified as 404.
- `backend/package.json` — registered the new controller error test.
- `src/services/auth.ts` and `src/services/__tests__/auth.test.ts` — corrected generic 404 wording and expectation.

## Required deployment and final validation

No deployment or PM2 restart occurred. To finish the requested production validation, an authorized AWS/SSM session must be available to this execution environment. Then build and deploy the reviewed backend code through the existing SSM workflow, restart only after build success, and inspect redacted PM2/Nginx logs. From an authenticated synthetic patient account and small synthetic PDF, verify: 201 upload; object presence in the private bucket; database row with correct owner/uploader IDs; list/detail/download URL retrieval; and unauthorized access rejection. Do not use a real patient's document. An Android APK is needed only to update the user-facing 404 message on the installed app; the backend upload fix must be deployed independently.

### SSM commands for the user's authenticated AWS session

These commands are **not executed** here. Run them in PowerShell after AWS authentication is restored and after the tested source changes are committed and made available to the server. They first inspect the PM2 working directory and status without printing the process environment:

```powershell
$InstanceId = 'i-0e46b8ac8ff34b685'
$Region = 'ap-south-1'
$Inspect = @'
set -eu
pm2 jlist | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const p=JSON.parse(s).find(x=>x.name==="smriticcare-backend");if(!p){console.error("PM2 process not found");process.exit(2)}console.log(JSON.stringify({name:p.name,status:p.pm2_env.status,cwd:p.pm2_env.pm_cwd,pid:p.pid}))})'
node --version
pm2 describe smriticcare-backend | sed -n '1,35p'
curl -fsS --max-time 10 http://127.0.0.1:5000/api/health
'@
$Parameters = @{ commands = @($Inspect) } | ConvertTo-Json -Compress
$CommandId = aws ssm send-command --instance-ids $InstanceId --region $Region --document-name AWS-RunShellScript --parameters $Parameters --query 'Command.CommandId' --output text
aws ssm get-command-invocation --command-id $CommandId --instance-id $InstanceId --region $Region --query '{Status:Status,Output:StandardOutputContent,Error:StandardErrorContent}' --output json
```

After checking the SSM command result and verifying the returned `cwd`, deploy only after these local code changes are published to a revision/artifact EC2 can access. The SSM script should resolve the repository root from the PM2 cwd (without printing PM2's environment), fetch and fast-forward only the reviewed branch, install backend dependencies, generate Prisma Client, and run `npm run build`. Restart `smriticare-backend` only if those steps pass; then inspect PM2 status and call `/api/health` and `/api/health/ready`. Do not apply migrations: the production schema is already migrated. The pending changes in this working tree are not yet on the server.
