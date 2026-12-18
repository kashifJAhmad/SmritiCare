# SmritiCare Production Database Preflight Guide

## Purpose and safety

Use [SMRITICARE_PRODUCTION_DATABASE_PREFLIGHT.sql](./SMRITICARE_PRODUCTION_DATABASE_PREFLIGHT.sql) to compare the production PostgreSQL catalog with the Medical Help schema before considering a migration. It checks table presence, model columns and defaults, ordered index key columns and uniqueness, foreign-key columns/targets/actions, Prisma migration-history structure, and migration records.

The SQL starts a `READ ONLY` transaction, uses catalog and `SELECT` queries, and ends with `COMMIT`. It contains no `CREATE`, `ALTER`, `DROP`, `TRUNCATE`, `INSERT`, `UPDATE`, `DELETE`, privilege changes, or migration command. It does not connect anywhere by itself. This agent did not connect to a database or execute the script.

## Run safely

1. Use an authorized account and a protected PostgreSQL service definition or password file. Do not put a password or connection string in chat, shell history, screenshots, or reports.
2. Prefer a database role that is read-only and has `USAGE` on `public` plus `SELECT` on `public."_prisma_migrations"`. The transaction also requests PostgreSQL read-only mode; a write-capable role does not make this script write-capable.
3. Confirm the target database name in the first result and confirm `transaction_read_only` is `on`. Stop if either check is unexpected.

Example PowerShell invocation using a service already configured by your administrator:

```powershell
psql "service=smriticare-prod-readonly" -X -v ON_ERROR_STOP=1 -f .\SMRITICARE_PRODUCTION_DATABASE_PREFLIGHT.sql
```

The service name is an example only. Configure it using your organization's secret handling. Do not paste credentials into the command.

The script targets Prisma's default PostgreSQL schema, `public`. Confirm the production schema with the database owner first if the application uses a custom schema. Do not edit the SQL to guess a schema.

## Reading object visibility results

The table inventory distinguishes:

- `PRESENT`: the named table is present in the `public` PostgreSQL catalog.
- `NOT FOUND IN PUBLIC CATALOGS`: no matching table was found and the role has `USAGE` on `public`.
- `INSUFFICIENT SCHEMA VISIBILITY`: the role lacks `USAGE`; absence cannot be concluded.

`select_privilege` separately reports whether the role can read a present table. The checks use `pg_catalog` to avoid `information_schema` silently omitting columns because the role lacks table privileges. Catalog visibility is still subject to the database role and schema; do not interpret a visibility-limited result as proof that an object is absent.

For columns, indexes, and foreign keys, `verification_status` distinguishes table absence, object absence, insufficient visibility, and definition mismatches. A missing column is only reported when its parent table is visible in the catalog. If a query errors due to permissions, stop and rerun only after the DBA grants the least privilege needed for this read-only inspection.

## Column checks

The column result compares the expected PostgreSQL type (including `timestamp(3)` precision and `varchar(512)` length), nullability, and default expression. `MATCH` means these checks agree. `TYPE/NULLABILITY MISMATCH`, `DEFAULT MISMATCH`, and `UNEXPECTED DEFAULT` require review. Defaults are compared semantically for the expected simple defaults: `CURRENT_TIMESTAMP`/`now()`, boolean `false`, and the appointment literal `UPCOMING`; PostgreSQL's display casts and parentheses are normalized for those comparisons. A default expression outside those expected forms is not treated as equivalent.

Expected models and representative fields:

- `public."MedicalDocument"`: id, patientId, uploaderId, title, documentType, doctorName, hospitalName, documentDate, storageKey, mimeType, fileSize, notes, createdAt, updatedAt, deletedAt.
- `public."MedicalAccessGrant"`: id, patientId, caregiverId, five permissions, grantedAt, updatedAt, revokedAt. Permission defaults must be false.
- `public."DoctorAppointment"`: id, patientId, doctorName, hospitalName, specialty, appointmentDate, address, contactNumber, notes, status, createdAt, updatedAt, deletedAt. Status defaults to `UPCOMING`.

## Index checks

For each expected index, the script reports the ordered key columns from `pg_index.indkey`, expected and actual uniqueness, validity/readiness, and `pg_get_indexdef`. Included columns are reported separately and do not replace or reorder key columns.

Expected ordered keys:

| Index | Ordered key columns | Unique |
| --- | --- | --- |
| `MedicalDocument_patientId_deletedAt_createdAt_idx` | patientId, deletedAt, createdAt | No |
| `MedicalDocument_patientId_documentType_documentDate_idx` | patientId, documentType, documentDate | No |
| `MedicalDocument_uploaderId_idx` | uploaderId | No |
| `MedicalAccessGrant_patientId_caregiverId_key` | patientId, caregiverId | Yes |
| `MedicalAccessGrant_patientId_revokedAt_idx` | patientId, revokedAt | No |
| `MedicalAccessGrant_caregiverId_revokedAt_idx` | caregiverId, revokedAt | No |
| `DoctorAppointment_patientId_deletedAt_appointmentDate_idx` | patientId, deletedAt, appointmentDate | No |
| `DoctorAppointment_patientId_status_appointmentDate_idx` | patientId, status, appointmentDate | No |

`MATCH` requires the named index to belong to the expected table, have the same ordered key columns and uniqueness, and be valid and ready. A similarly named index on another table is reported separately. A differently ordered index is a definition mismatch.

## Foreign-key checks

Each expected FK is compared by its ordered local columns, referenced schema/table/columns, `ON DELETE`, `ON UPDATE`, and validation status. Expected references are to `public."User"("id")`; all five medical relationships must use `ON DELETE RESTRICT ON UPDATE CASCADE`.

`MATCH` requires all listed elements to agree and the constraint to be validated. `FOREIGN KEY NOT FOUND`, `DEFINITION MISMATCH`, or `FOREIGN KEY NOT VALIDATED` requires DBA review. Constraint names alone are not treated as proof of correctness.

## Prisma migration history

The script checks the expected `_prisma_migrations` columns, prints the expected local migration IDs, and returns existing migration records (migration name, checksum, start/finish/rollback times, and applied step count) as read-only XML. If the table is absent or the role lacks visibility/`SELECT`, it returns an explicit status instead of claiming no migrations exist.

Expected IDs in repository order:

1. `20261202000100_initial_schema`
2. `20261216000100_caregiver_ecosystem`
3. `20261216000200_medical_documents` — review-only MedicalDocument base-table migration.
4. `20261217000100_medical_access_grants`
5. `20261217000200_doctor_appointments`
6. `20261217000300_medical_document_uploader`

For a successfully completed migration record, expect `finished_at` populated, `rolled_back_at` null, and the expected applied-step count. A failed/incomplete record, a rolled-back record, duplicate/repeated attempts, an unexpected migration name, or checksum mismatch needs investigation. Prisma's checksum should be compared with the reviewed migration contents using the project's migration tooling and DBA guidance; do not edit an applied migration to force a checksum match.

## Interpret schema and history together

| Catalog structure | Migration history | Meaning / safe response |
| --- | --- | --- |
| Expected objects and definitions match | Corresponding records are complete | Catalog and history agree for the inspected objects; this is not migration/deployment approval. |
| Object absent in a visible schema | Its migration record is absent | It may be pending. Validate migration order and schema against isolated staging first. |
| Object present | Migration record absent | Could be manual/out-of-band creation or a baseline mismatch. Do not assume it is safe to create it; compare exact structure and reconcile history with the DBA. |
| Migration record complete | Object absent or definition differs | Possible wrong database/schema, manual alteration, or drift. Stop and investigate; do not rerun blindly. |
| Schema or object visibility insufficient | Any history result | The inspection is inconclusive. Obtain least-privilege catalog visibility and rerun. |
| Migration table missing or unreadable | Medical tables may still exist | Migration history is unknown. This does not prove the Medical Help tables are absent. |

**A missing migration record does not mean its table is missing.** Physical catalog state and migration history are independent evidence and must both be reconciled.

## Known repository caveat

The repository previously lacked a base PostgreSQL migration creating `MedicalDocument`. A review-only migration named `20261216000200_medical_documents` was added before the grants, appointments, and uploader migrations. It creates the base table with a patient FK using `ON DELETE RESTRICT`; the later uploader migration adds/backfills `uploaderId` and assumes that base table exists.

Production migration history and physical schema have not been verified. Do not run `prisma migrate deploy` until this output is reviewed. If later migrations or the table/uploader column already exist out of band, do not blindly apply the new base migration. Have the DBA determine whether migration history needs baselining or whether a reviewed forward-only migration is appropriate.

## Static review performed

The SQL was statically reviewed for read-only transaction mode, catalog-only inspection, and absence of write/DDL or migration statements. `git diff --check` was run. No production database was contacted and no migration was executed.
