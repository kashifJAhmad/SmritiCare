# SmritiCare S3 Security Audit Report

**Date:** 2026-12-16  
**Scope:** Local source/test audit plus the EC2 results supplied in the task. No live S3 objects were read, written, or deleted from this workstation. No IAM policy, production environment, database, deployment, or PM2 process was changed.

## 1. Infrastructure verification summary

| Check | Status | Evidence |
|---|---|---|
| Production EC2 identity | VERIFIED ON EC2 (user-provided) | Supplied `aws sts get-caller-identity` result reports account `003107248534` and assumed role `SmritiCareEC2S3Role` on instance `i-0e46b8ac8ff34b685`. Not independently repeated from this workstation. |
| Bucket exists/region | VERIFIED ON EC2 (user-provided) | Supplied `head-bucket` succeeds for the named bucket in `ap-south-1`; supplied location query is AccessDenied. |
| Bucket listing | VERIFIED ON EC2 (user-provided) | Supplied `list-objects-v2 --max-keys 1` succeeds; user reports memory objects exist. No object keys or patient data were inspected here. |
| Block Public Access | VERIFIED IN AWS CONSOLE (user-provided) | Block all public access is ON and all four individual Block Public Access settings are enabled for the named bucket. This is correctly configured to prevent public access through bucket policies and ACLs. |
| Object Ownership | VERIFIED IN AWS CONSOLE (user-provided) | Bucket owner enforced; ACLs disabled. This is the recommended ownership configuration and is compatible with the reviewed application, which does not set ACLs. |
| Default encryption | VERIFIED IN AWS CONSOLE (user-provided) | Default SSE-S3 using Amazon S3 managed keys is enabled for new objects. This confirms default encryption for new uploads; it does not verify encryption status of every pre-existing object. |
| Application Put/Get/Delete | NOT TESTED against AWS | Source uses these operations, but no live upload, download, or deletion test was run. |
| TLS-only bucket policy | NOT VERIFIED | No bucket policy condition requiring `aws:SecureTransport` was provided or queried. The SDK normally uses HTTPS, but bucket-level enforcement remains unverified. |
| S3 IAM policy | PARTIALLY VERIFIED | `ListBucket` is allowed per provided test. `GetBucketLocation` is denied. Object-level application actions remain untested. |
| Local automated tests | PASSED | `backend npm test` completed: Prisma generation/TypeScript build and all configured storage, profile-image, auth, CORS, sync-ownership, caregiver, and staging-preflight tests passed. S3 calls in added checks use a mock client. |
| Production change | NONE | No IAM changes, uploads, downloads, deletes, policy reads, deploys, or process restarts were made. |

## 2. Existing S3 implementation

File: `backend/src/services/storage.service.ts`.

- Initializes `S3Client` with configured `AWS_REGION` and no static credentials, so the AWS SDK default credential chain is used. On EC2 this is intended to use the instance role.
- Uses `PutObjectCommand` for memory and profile uploads, `GetObjectCommand` for signed retrieval, and `DeleteObjectCommand` for cleanup.
- Memory image/audio keys are generated below `memories/<patientId>/<uuid>.<extension>`; profile images below `profiles/<userId>/<uuid>.<extension>`.
- Memory and profile signed GET URLs expire after 300 seconds.
- There is no `ListObjects`, `HeadObject`, bucket-location, or multipart operation in the application source reviewed.
- Memory objects are deleted through the durable `MemoryMediaDeletion` queue; profile deletion is used for compensating cleanup after an unreferenced failed profile upload. No general user-driven profile-object deletion API was found.
- Legacy non-S3 URLs and `/uploads/...` paths are preserved for backwards compatibility.

### Application-level authorization and ownership

- Profile image upload route requires JWT authentication; the owner ID comes from the authenticated request. The handler validates image size, MIME, and basic file signature before upload. Managed profile keys are owner scoped.
- Memory upload route requires JWT authentication. When a caregiver targets a different patient, the controller checks caregiver role, an active relationship, and patient caregiver-access consent before creating the key and writing the object. The database memory owner is the target patient; creator attribution is the actor.
- Memory reads use the authenticated user's own ID or `getPatientMemoriesForCaregiver`, which enforces active relationship and consent before resolving signed URLs.
- Memory/profile deletion helpers validate managed keys against the relevant owner. Caregiver deletion validates relationship/consent and the outbox row's patient owner before S3 delete.
- Key validators reject foreign owner IDs, malformed UUIDs/extensions, path separators/backslashes, traversal, and unsupported media suffixes.

### Issues found and local fixes

1. **Memory S3 upload boundary only checked the `memories/` prefix.** Its only current HTTP caller generated an owner-scoped UUID key after authorization, but the exported storage function itself could accept another user's key if a future caller passed one. It now requires `ownerId` and `isOwnedMemoryObjectKey` validation before `PutObject`. The controller passes the authorized patient ID.
2. **Missing bucket configuration silently selected the production bucket.** This could send a misconfigured local/test process to production if credentials existed. The storage module now fails closed when `S3_BUCKET_NAME` is empty instead of defaulting to the production bucket. Tests set an isolated fake bucket name and verify the missing-config failure.
3. **Memory URL signing errors could escape as raw AWS errors.** Memory serialization now wraps signing failures in `MemoryMediaSerializationError` with a generic message, preventing controllers from returning provider details, object names, or request metadata. Profile-image signing was already wrapped in a generic typed error.

Files changed locally:

- `backend/src/services/storage.service.ts`
- `backend/src/controllers/memoryUpload.controller.ts`
- `backend/tests/storage.service.test.cjs`
- `backend/tests/memoryDeletion.service.test.cjs`
- `backend/tests/profileImage.service.test.cjs`

No schema changes were made. No production data or object was changed.

### Remaining application-level hardening note

Memory upload routes enforce allowlisted declared MIME types and a 25 MiB size limit. Unlike profile-image validation, memory-photo upload does not currently verify that file bytes match the declared image MIME. This was not changed in this audit because media compatibility should be tested with real app-generated photo/audio fixtures first. Voice MIME is also declared by the client. Consider adding content-signature validation and regression fixtures before relying on MIME as content verification.

## 3. Minimum IAM permissions derived from application code

Recommended application-role object actions:

- `s3:PutObject`
- `s3:GetObject`
- `s3:DeleteObject`

Restrict resources to the two application key prefixes:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "SmritiCarePrivateMediaObjects",
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:GetObject",
        "s3:DeleteObject"
      ],
      "Resource": [
        "arn:aws:s3:::smriticcare-private-files-kashif-2026-2/memories/*",
        "arn:aws:s3:::smriticcare-private-files-kashif-2026-2/profiles/*"
      ]
    }
  ]
}
```

This is a proposed least-privilege application statement, **not an instruction to replace the current policy**. Keep operator/console permissions separate from the application role. `s3:ListBucket` is not needed by the application code reviewed; it may be retained in a separate operational policy if administrators need listing. `s3:GetBucketLocation` is not used by the app and should not be added for this integration.

The bucket Console evidence reports default SSE-S3, so this application policy does not require KMS key permissions for that default-encryption configuration. Confirm any object-specific encryption overrides separately if they are introduced. No KMS action is included in the policy above.

## 4. IAM permissions currently verified

| Action/permission | Status |
|---|---|
| `s3:ListBucket` | VERIFIED ON EC2 per supplied successful list test. Application does not require it. |
| `s3:GetBucketLocation` | DENIED per supplied EC2 result; application does not require it. |
| `s3:PutObject` on both prefixes | NOT TESTED against AWS. Required by code. |
| `s3:GetObject` on both prefixes | NOT TESTED against AWS. Required when clients retrieve media through signed URLs. |
| `s3:DeleteObject` on both prefixes | NOT TESTED against AWS. Required by cleanup paths. |
| KMS key actions | NOT REQUIRED for the reported default SSE-S3 configuration; object-level overrides were not verified. |

## 5. Security audit findings

| Control | Status | Finding |
|---|---|---|
| Private bucket/no public access | VERIFIED IN AWS CONSOLE (user-provided) | Block all public access is ON and all four individual settings are enabled. This prevents public access through bucket policies and ACLs. Other policy conditions still merit review. |
| Object ownership | VERIFIED IN AWS CONSOLE (user-provided) | Bucket owner enforced and ACLs disabled; recommended configuration. The application does not set an ACL. |
| Default encryption at rest | VERIFIED FOR NEW OBJECTS (user-provided AWS Console evidence) | Default SSE-S3 with Amazon S3 managed keys is enabled for new objects. Individual existing objects were not inspected, so do not infer that every existing object was verified as encrypted. |
| TLS-only bucket access | NOT VERIFIED | Client uses AWS SDK HTTPS defaults, but no bucket-policy deny for `aws:SecureTransport=false` was inspected. |
| URL expiration | PASSED in source | Presigned reads use 300 seconds. These are bearer URLs and can remain usable until expiry even after a caregiver disconnects; the short lifetime limits, but does not instantly revoke, a URL already issued. |
| Cross-user ownership | PASSED locally | Managed keys validate exact owner; caregiver API paths check relationship/consent before sign/read/delete. Memory upload boundary has now been hardened too. |
| Path traversal | PASSED locally for managed keys | Strict key formats reject traversal, backslashes, foreign owners, and malformed UUID/extensions. |
| Upload size/MIME | PASSED with limitation | Multer limits memory files to 25 MiB and profile images to 5 MiB. Profile bytes are signature-checked; memory media currently trusts allowlisted MIME declarations. |
| Signed URL logging | PASSED in inspected source; host logs NOT VERIFIED | No application logging of signed URLs/object keys was found in reviewed code. EC2/PM2/Nginx/CloudWatch logs were not available for inspection. API responses intentionally include short-lived signed URLs. |
| S3 error handling | PASSED after local fix | Upload/profile handlers return generic errors; memory presign errors are now sanitized; deletion queue stores a generic retry error rather than provider details. |

## 6. Safe verification plan (staging only)

No real AWS data test was performed. Use a dedicated staging patient/caregiver pair, isolated staging bucket, and disposable random object IDs only:

1. Upload a known JPG/PNG/WebP memory image through the authenticated staging memory upload endpoint; verify DB record owner is the selected test patient and object metadata/content type is correct.
2. Upload a profile image through the authenticated staging profile endpoint; verify the object path is under the test user's `profiles/` prefix.
3. Retrieve the memory and profile through normal authorized endpoints; GET each returned presigned URL over HTTPS and confirm expected bytes/MIME without logging or sharing the URL.
4. Attempt retrieval/upload as an unrelated test user and after caregiver disconnection; expect backend authorization rejection before a signed URL is returned.
5. Submit a foreign-owner key and traversal/malformed keys to unit/internal validation paths; verify rejection occurs before S3 calls.
6. Wait more than 300 seconds, then confirm the expired test URL is rejected by S3. Account for temporary credential/session expiry as an earlier bound.
7. Create a clearly identified disposable test object and delete only that object through the intended cleanup path; verify a repeat delete is safe. Never select an existing patient object.

Production S3 operations were not used for these tests. Do not run the deletion scenario until the object is positively identified as a disposable staging test object.

## 7. Production risks and administrator approval steps

1. Public Access Block, ownership controls, and default SSE-S3 are reported verified in AWS Console. Confirm the TLS-only bucket policy and any other bucket policy conditions; those remain unverified.
2. Compare the attached role's current policy to the proposed prefix-restricted object statement. Do not edit the production policy under this audit; any change requires administrator approval and a planned cutover.
3. Verify the production process has the expected `AWS_REGION` and `S3_BUCKET_NAME` without printing environment contents. New code now fails startup if bucket name is absent, so confirm it is set before deploying this code.
4. Verify `PutObject`, `GetObject`, and `DeleteObject` only with a dedicated staging bucket/account. Do not use real patient records or delete production objects for verification.
5. If admin later authorizes production changes, apply only the reviewed IAM statement and verify through the app with a disposable, approved test user/object. No IAM change is required solely for the `GetBucketLocation` denial.

## 8. Test results and boundaries

- Executed: `backend npm test` — **PASSED**. This runs the backend build and configured service/auth/ownership/staging tests.
- Added tests confirm a valid memory key can produce a mocked `PutObject`, foreign/malformed keys are rejected before the mock S3 client is called, missing bucket config fails closed, and signing errors are sanitized.
- Profile-image tests cover signature, auth, owner-key normalization, generic S3 failure behavior, and upload compensation using mocks.
- No AWS calls, real S3 upload/download/delete, bucket-configuration queries, EC2 log inspection, database change, deployment, PM2 restart, APK build, commit, or push was performed by this audit.

## Recommended next actions

1. Deploy the local code fixes only after normal code review and approval; do not restart production as part of this audit.
2. The supplied AWS Console evidence confirms Block Public Access, Bucket owner enforced, and default SSE-S3 for new objects. Verify the TLS-only policy, and do not treat existing object encryption as individually audited.
3. Use a separate staging bucket and test users for end-to-end object operations.
4. Keep application IAM limited to `PutObject`, `GetObject`, and `DeleteObject` on `memories/*` and `profiles/*`; keep bucket listing/operator access separate.
5. Treat the supplied `GetBucketLocation` denial as non-blocking for current code; do not grant that action unless a future feature actually calls it.
