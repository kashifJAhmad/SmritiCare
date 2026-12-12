# Profile Image Upload Audit

## Root cause

The React Native upload code selected its browser upload path by checking whether `window` exists. React Native defines a `window` global, so Android could enter the browser branch and try to read a device `file://` URI with ordinary `fetch`. That produces the reported network failure before the authenticated upload reaches Express.

## Fixes made

- Select the browser branch using `Platform.OS === "web"`.
- On native, append the picker asset as React Native's `{ uri, name, type }` FormData descriptor.
- Preserve picker MIME type and filename, normalize `image/jpg` to `image/jpeg`, and reject unsupported formats or files over 5 MB before sending.
- Keep the JWT `Authorization: Bearer …` header and leave multipart `Content-Type` unset so React Native supplies the boundary.
- Add a 60-second upload timeout and distinguish timeout/network errors from server responses.
- Use the native image picker with 1024-pixel bounds; request Android camera permission and rely on the system picker for scoped gallery access.
- Apply the same upload handling to patient and caregiver profile screens.

## Backend contract inspected

`POST /api/auth/profile-image`, authenticated with JWT, accepts multipart field `image`. The backend uses in-memory Multer, allows JPEG/PNG/WEBP, enforces 5 MB, uploads to private S3, persists an object key, and returns a signed display URL. No backend, IAM, database, or bucket changes were made.

## Verification

- TypeScript check: PASS.
- Root Jest: PASS (1 suite, 2 tests).
- Profile-image upload recovery test: PASS (5 cases).
- Backend suite: PASS, including profile MIME/signature/size/auth checks, S3 failure handling, owner-scoped keys and exact-origin CORS.
- Production upload and retrieval: NOT TESTED in this environment. The API hostname could not be resolved here; no production account, S3 object, or database record was created.
- Physical Android gallery/camera upload: NOT TESTED; ADB could not start.

## Remaining limitation

The actual production S3 role/bucket permissions and signed URL retrieval need a real authenticated device test. Source and backend unit tests cannot prove the EC2 role or the deployed PM2 version is correct.
