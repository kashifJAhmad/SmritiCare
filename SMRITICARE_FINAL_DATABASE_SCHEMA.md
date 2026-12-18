# SmritiCare Final Database Schema

This document describes `backend/prisma/schema.prisma` after the local audit changes. The production migration sequence was applied and catalog-verified through Supabase MCP on 2026-12-18; see [the production migration report](./SMRITICARE_PRODUCTION_MIGRATION_REPORT.md) for verification evidence and limits.

## Tables and principal columns

| Table | Columns |
| --- | --- |
| `User` | `id`, `fullName`, `email`, `password`, `role`, `patientCode`, `age`, `phone`, `dateOfBirth`, `gender`, `address`, `city`, `bloodGroup`, `medicalNotes`, `profileImageUrl`, `language`, `caregiverName`, `caregiverAccess`, `gpsSharing`, `textSize`, `createdAt`, `updatedAt` |
| `CaregiverPatient` | `id`, `caregiverId`, `patientId`, `createdAt`, `updatedAt` |
| `CaregiverInvite` | `id`, `caregiverId`, `code`, `expiresAt`, `used`, `createdAt`, `updatedAt` |
| `CaregiverConnectionRequest` | `id`, `caregiverId`, `patientId`, `status`, `requestedAt`, `updatedAt`, `acceptedAt`, `rejectedAt`, `cancelledAt`, `disconnectedAt`, `actionedById` |
| `Memory` | `id`, `userId`, `title`, `description`, `imageUrl`, `audioUrl`, `category`, `type`, `createdById`, `updatedById`, `createdByRole`, `deletedAt`, `createdAt`, `updatedAt` |
| `MemoryMediaDeletion` | `id`, `userId`, `memoryId`, `objectKey`, `attempts`, `lastError`, `deletedAt`, `createdAt` |
| `Task` | `id`, `userId`, `title`, `description`, `category`, `scheduledAt`, `completed`, `reminderEnabled`, `repeatType`, `createdAt`, `updatedAt` |
| `EmergencyContact` | `id`, `userId`, `name`, `relationship`, `phone`, `createdAt`, `updatedAt` |
| `CaregiverObservation` | `id`, `patientId`, `caregiverId`, `text`, `category`, `status`, `createdAt`, `updatedAt`, `deletedAt` |
| `CaregiverObservationAuditEntry` | `id`, `observationId`, `patientId`, `caregiverId`, `recordType`, `previousValue`, `newValue`, `reason`, `createdAt` |
| `CaregiverAssessment` | `id`, `patientId`, `caregiverId`, `score`, `category`, `notes`, `reason`, `recordedAt`, `updatedAt`, `deletedAt` |
| `CognitiveAuditEntry` | `id`, `patientId`, `caregiverId`, `assessmentId`, `recordType`, `previousValue`, `newValue`, `reason`, `createdAt` |
| `Game` | `id`, `name`, `description`, `category`, `difficulty`, `active`, `createdAt` |
| `GameResult` | `id`, `userId`, `gameId`, `score`, `duration`, `playedAt` |
| `CognitiveScore` | `id`, `userId`, `score`, `memory`, `attention`, `reaction`, `recordedAt` |
| `PatientLocation` | `id`, `patientId`, `latitude`, `longitude`, `accuracy`, `updatedAt`, `createdAt` |
| `PatientLocationHistory` | `id`, `patientId`, `latitude`, `longitude`, `accuracy`, `source`, `sessionId`, `recordedAt`, `receivedAt` |
| `MedicalDocument` | `id`, `patientId`, `uploaderId`, `title`, `documentType`, `doctorName`, `hospitalName`, `documentDate`, `storageKey`, `mimeType`, `fileSize`, `notes`, `createdAt`, `updatedAt`, `deletedAt` |
| `MedicalAccessGrant` | `id`, `patientId`, `caregiverId`, `canViewDocuments`, `canUploadDocuments`, `canDownloadDocuments`, `canManageAppointments`, `canDeleteDocuments`, `grantedAt`, `updatedAt`, `revokedAt` |
| `DoctorAppointment` | `id`, `patientId`, `doctorName`, `hospitalName`, `specialty`, `appointmentDate`, `address`, `contactNumber`, `notes`, `status`, `createdAt`, `updatedAt`, `deletedAt` |
| `Alert` | `id`, `patientId`, `caregiverId`, `category`, `typeLabel`, `title`, `description`, `badge`, `status`, `sourceType`, `sourceId`, `createdAt`, `updatedAt`, `acknowledgedAt`, `resolvedAt` |

Enums: `UserRole`, `ConnectionRequestStatus`, `ObservationStatus`, `AlertStatus`, `AlertSourceType`.

## Keys, relationships and deletion behavior

- Every model uses a string primary key; Prisma-created IDs use `cuid()` except client-generated `PatientLocationHistory.id`.
- `User.email`, nullable `User.patientCode`, `Game.name`, `CaregiverInvite.code`, `PatientLocation.patientId`, and the caregiver/patient pair are unique.
- Patient-owned history (`Memory`, `Task`, observations, assessments, game results, cognitive scores, medical records, appointments) uses restrictive user FKs so account deletion cannot silently erase retained records.
- MedicalDocument has separate restrictive patient and uploader references; uploader identity does not transfer ownership.
- MedicalAccessGrant has one unique row per patient/caregiver pair. Every permission defaults false; revocation uses `revokedAt`.
- DoctorAppointment is patient-owned and restrictive; archival uses `deletedAt` and status.
- Caregiver audit rows restrict deletion of referenced actors and source records.
- Caregiver requests/connections, invites, alerts and location data retain the existing Cascade/SetNull semantics. These are relationship, notification, or consent-sensitive current-state records, not the protected immutable patient history.
- `MemoryMediaDeletion` intentionally has no FK to `Memory`, allowing a durable S3 cleanup retry to remain after a memory row is removed. It stores private object keys, not public S3 URLs.

## Indexes and business constraints

The schema defines account/role indexes for caregiver workflows; patient/deleted/date indexes for memories, documents and appointments; patient/type/date and uploader indexes for medical document access; unique patient/caregiver grants; patient/caregiver indexes for assessments and observations; patient/timestamp/session indexes for location history; and owner/game/time indexes for scores/results. `Alert` is unique by caregiver/source type/source ID and indexed by patient, caregiver, status, created time and source.

Additional migration SQL provides append-only audit triggers and immutable game/cognitive result triggers, RLS on new application tables and `_prisma_migrations`, and explicit database privilege revocation for Supabase client roles. No row policies are intended for direct Data API access: authentication is SmritiCare's custom Express JWT and the server is the database access boundary. Two redundant ordinary indexes have been removed from the final Prisma schema; the equivalent unique indexes remain. Prisma schema alone does not express triggers or grants.

## Authorization invariants

1. Backend JWT identity is the actor; request-supplied patient IDs are not trusted without an active relationship/permission check.
2. A caregiver relationship does not imply medical access.
3. Medical document and appointment access requires an active `MedicalAccessGrant` with the operation-specific permission; revoked grants deny new API access and new signed URL issuance.
4. S3 remains private; the database stores managed object keys and the API issues short-lived signed URLs only after authorization.
5. Game results and patient cognitive scores are distinct records and are immutable after creation; synchronization retries with the same stable ID are idempotent and owner-scoped.
6. GPS sharing and caregiver access remain consent/relationship checked in the application layer; RLS and DB ownership do not replace those checks.
