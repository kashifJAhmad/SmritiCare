-- SmritiCare Medical Help production preflight.
-- Catalog-only SELECT checks. Run with an authorized read-only PostgreSQL role.
-- This file contains no data/schema changes and invokes no migration command.

BEGIN TRANSACTION READ ONLY;

-- 1. Confirm connection context and transaction safety. Require transaction_read_only = on.
SELECT current_database() AS connected_database,
       current_schema() AS current_schema,
       current_setting('transaction_read_only') AS transaction_read_only,
       has_schema_privilege(current_user, 'public', 'USAGE') AS public_schema_usage;

-- 2. Table inventory. A catalog miss is only definitive when the role can inspect
-- the public schema; otherwise it is explicitly reported as insufficient visibility.
WITH expected(table_name, purpose) AS (
    VALUES
        ('MedicalDocument', 'Patient-owned medical document metadata'),
        ('MedicalAccessGrant', 'Granular patient-to-caregiver permissions'),
        ('DoctorAppointment', 'Patient-owned appointment records'),
        ('_prisma_migrations', 'Prisma migration history')
)
SELECT e.table_name,
       e.purpose,
       n.nspname AS found_schema,
       c.relkind AS relation_kind,
       CASE
         WHEN c.oid IS NOT NULL THEN 'PRESENT'
         WHEN NOT has_schema_privilege(current_user, 'public', 'USAGE') THEN 'INSUFFICIENT SCHEMA VISIBILITY'
         ELSE 'NOT FOUND IN PUBLIC CATALOGS'
       END AS object_status,
       CASE WHEN c.oid IS NOT NULL
            THEN has_table_privilege(current_user, c.oid, 'SELECT')
       END AS select_privilege
FROM expected e
LEFT JOIN pg_catalog.pg_namespace n ON n.nspname = 'public'
LEFT JOIN pg_catalog.pg_class c
       ON c.relnamespace = n.oid
      AND c.relname = e.table_name
      AND c.relkind IN ('r', 'p')
ORDER BY e.table_name;

-- 3. Model columns. pg_catalog is used so results do not disappear merely because
-- information_schema filters columns by table privileges. A table miss is separated
-- from a missing column. timestamp(3) precision and varchar length are checked.
WITH expected_columns(table_name, column_name, expected_type, expected_nullable,
                      expected_default_kind, expected_default) AS (
    VALUES
        ('MedicalDocument', 'id', 'text', 'NO', 'NONE', NULL::text),
        ('MedicalDocument', 'patientId', 'text', 'NO', 'NONE', NULL::text),
        ('MedicalDocument', 'uploaderId', 'text', 'NO', 'NONE', NULL::text),
        ('MedicalDocument', 'title', 'text', 'NO', 'NONE', NULL::text),
        ('MedicalDocument', 'documentType', 'text', 'NO', 'NONE', NULL::text),
        ('MedicalDocument', 'doctorName', 'text', 'YES', 'NONE', NULL::text),
        ('MedicalDocument', 'hospitalName', 'text', 'YES', 'NONE', NULL::text),
        ('MedicalDocument', 'documentDate', 'timestamp(3) without time zone', 'YES', 'NONE', NULL::text),
        ('MedicalDocument', 'storageKey', 'character varying(512)', 'NO', 'NONE', NULL::text),
        ('MedicalDocument', 'mimeType', 'text', 'NO', 'NONE', NULL::text),
        ('MedicalDocument', 'fileSize', 'integer', 'NO', 'NONE', NULL::text),
        ('MedicalDocument', 'notes', 'text', 'YES', 'NONE', NULL::text),
        ('MedicalDocument', 'createdAt', 'timestamp(3) without time zone', 'NO', 'CURRENT_TIMESTAMP', 'CURRENT_TIMESTAMP'),
        ('MedicalDocument', 'updatedAt', 'timestamp(3) without time zone', 'NO', 'NONE', NULL::text),
        ('MedicalDocument', 'deletedAt', 'timestamp(3) without time zone', 'YES', 'NONE', NULL::text),
        ('MedicalAccessGrant', 'id', 'text', 'NO', 'NONE', NULL::text),
        ('MedicalAccessGrant', 'patientId', 'text', 'NO', 'NONE', NULL::text),
        ('MedicalAccessGrant', 'caregiverId', 'text', 'NO', 'NONE', NULL::text),
        ('MedicalAccessGrant', 'canViewDocuments', 'boolean', 'NO', 'FALSE', 'false'),
        ('MedicalAccessGrant', 'canUploadDocuments', 'boolean', 'NO', 'FALSE', 'false'),
        ('MedicalAccessGrant', 'canDownloadDocuments', 'boolean', 'NO', 'FALSE', 'false'),
        ('MedicalAccessGrant', 'canManageAppointments', 'boolean', 'NO', 'FALSE', 'false'),
        ('MedicalAccessGrant', 'canDeleteDocuments', 'boolean', 'NO', 'FALSE', 'false'),
        ('MedicalAccessGrant', 'grantedAt', 'timestamp(3) without time zone', 'NO', 'CURRENT_TIMESTAMP', 'CURRENT_TIMESTAMP'),
        ('MedicalAccessGrant', 'updatedAt', 'timestamp(3) without time zone', 'NO', 'NONE', NULL::text),
        ('MedicalAccessGrant', 'revokedAt', 'timestamp(3) without time zone', 'YES', 'NONE', NULL::text),
        ('DoctorAppointment', 'id', 'text', 'NO', 'NONE', NULL::text),
        ('DoctorAppointment', 'patientId', 'text', 'NO', 'NONE', NULL::text),
        ('DoctorAppointment', 'doctorName', 'text', 'NO', 'NONE', NULL::text),
        ('DoctorAppointment', 'hospitalName', 'text', 'YES', 'NONE', NULL::text),
        ('DoctorAppointment', 'specialty', 'text', 'YES', 'NONE', NULL::text),
        ('DoctorAppointment', 'appointmentDate', 'timestamp(3) without time zone', 'NO', 'NONE', NULL::text),
        ('DoctorAppointment', 'address', 'text', 'YES', 'NONE', NULL::text),
        ('DoctorAppointment', 'contactNumber', 'text', 'YES', 'NONE', NULL::text),
        ('DoctorAppointment', 'notes', 'text', 'YES', 'NONE', NULL::text),
        ('DoctorAppointment', 'status', 'text', 'NO', 'LITERAL', '''UPCOMING'''),
        ('DoctorAppointment', 'createdAt', 'timestamp(3) without time zone', 'NO', 'CURRENT_TIMESTAMP', 'CURRENT_TIMESTAMP'),
        ('DoctorAppointment', 'updatedAt', 'timestamp(3) without time zone', 'NO', 'NONE', NULL::text),
        ('DoctorAppointment', 'deletedAt', 'timestamp(3) without time zone', 'YES', 'NONE', NULL::text)
), actual AS (
    SELECT t.relname AS table_name,
           a.attname AS column_name,
           pg_catalog.format_type(a.atttypid, a.atttypmod) AS actual_type,
           CASE WHEN a.attnotnull THEN 'NO' ELSE 'YES' END AS actual_nullable,
           pg_catalog.pg_get_expr(d.adbin, d.adrelid) AS actual_default
    FROM pg_catalog.pg_class t
    JOIN pg_catalog.pg_namespace n ON n.oid = t.relnamespace
    JOIN pg_catalog.pg_attribute a ON a.attrelid = t.oid
    LEFT JOIN pg_catalog.pg_attrdef d
           ON d.adrelid = t.oid AND d.adnum = a.attnum
    WHERE n.nspname = 'public'
      AND t.relkind IN ('r', 'p')
      AND a.attnum > 0
      AND NOT a.attisdropped
      AND t.relname IN ('MedicalDocument', 'MedicalAccessGrant', 'DoctorAppointment')
), compared AS (
    SELECT e.*,
           a.actual_type,
           a.actual_nullable,
           a.actual_default,
           EXISTS (
             SELECT 1 FROM pg_catalog.pg_class t
             JOIN pg_catalog.pg_namespace n ON n.oid = t.relnamespace
             WHERE n.nspname = 'public' AND t.relname = e.table_name
               AND t.relkind IN ('r', 'p')
           ) AS table_exists
    FROM expected_columns e
    LEFT JOIN actual a USING (table_name, column_name)
)
SELECT table_name,
       column_name,
       expected_type,
       actual_type,
       expected_nullable,
       actual_nullable,
       expected_default,
       actual_default,
       CASE
         WHEN actual_type IS NULL AND NOT table_exists
              AND NOT has_schema_privilege(current_user, 'public', 'USAGE')
           THEN 'INSUFFICIENT SCHEMA VISIBILITY'
         WHEN actual_type IS NULL AND NOT table_exists THEN 'TABLE NOT FOUND'
         WHEN actual_type IS NULL THEN 'COLUMN NOT FOUND'
         WHEN actual_type <> expected_type OR actual_nullable <> expected_nullable THEN 'TYPE/NULLABILITY MISMATCH'
         WHEN expected_default_kind = 'NONE' AND actual_default IS NOT NULL THEN 'UNEXPECTED DEFAULT'
         WHEN expected_default_kind = 'NONE' THEN 'MATCH'
         WHEN expected_default_kind = 'CURRENT_TIMESTAMP'
              AND lower(regexp_replace(coalesce(actual_default, ''), '[()[:space:]]', '', 'g'))
                  IN ('current_timestamp', 'now') THEN 'MATCH'
         WHEN expected_default_kind = 'FALSE'
              AND lower(regexp_replace(coalesce(actual_default, ''), '::boolean|[()[:space:]]', '', 'g')) = 'false' THEN 'MATCH'
         WHEN expected_default_kind = 'LITERAL'
              AND regexp_replace(coalesce(actual_default, ''), '::text|[()[:space:]]', '', 'g') = expected_default THEN 'MATCH'
         ELSE 'DEFAULT MISMATCH'
       END AS verification_status
FROM compared
ORDER BY table_name, column_name;

-- 4. Required indexes. Compare uniqueness and the ordered KEY columns (included
-- columns are reported separately in the index definition and are not key columns).
WITH expected_indexes(table_name, index_name, expected_columns, expected_unique) AS (
    VALUES
        ('MedicalDocument', 'MedicalDocument_patientId_deletedAt_createdAt_idx', ARRAY['patientId', 'deletedAt', 'createdAt']::text[], false),
        ('MedicalDocument', 'MedicalDocument_patientId_documentType_documentDate_idx', ARRAY['patientId', 'documentType', 'documentDate']::text[], false),
        ('MedicalDocument', 'MedicalDocument_uploaderId_idx', ARRAY['uploaderId']::text[], false),
        ('MedicalAccessGrant', 'MedicalAccessGrant_patientId_caregiverId_key', ARRAY['patientId', 'caregiverId']::text[], true),
        ('MedicalAccessGrant', 'MedicalAccessGrant_patientId_revokedAt_idx', ARRAY['patientId', 'revokedAt']::text[], false),
        ('MedicalAccessGrant', 'MedicalAccessGrant_caregiverId_revokedAt_idx', ARRAY['caregiverId', 'revokedAt']::text[], false),
        ('DoctorAppointment', 'DoctorAppointment_patientId_deletedAt_appointmentDate_idx', ARRAY['patientId', 'deletedAt', 'appointmentDate']::text[], false),
        ('DoctorAppointment', 'DoctorAppointment_patientId_status_appointmentDate_idx', ARRAY['patientId', 'status', 'appointmentDate']::text[], false)
), found AS (
    SELECT e.*,
           t.oid AS table_oid,
           ix.oid AS index_oid,
           i.indrelid AS indexed_table_oid,
           i.indisunique,
           i.indisvalid,
           i.indisready,
           i.indnkeyatts,
           i.indnatts,
           pg_catalog.pg_get_indexdef(ix.oid) AS actual_definition,
           keycols.columns AS actual_key_columns,
           included.columns AS actual_included_columns
    FROM expected_indexes e
    LEFT JOIN pg_catalog.pg_namespace ns ON ns.nspname = 'public'
    LEFT JOIN pg_catalog.pg_class t
           ON t.relnamespace = ns.oid AND t.relname = e.table_name AND t.relkind IN ('r', 'p')
    LEFT JOIN pg_catalog.pg_class ix
           ON ix.relnamespace = ns.oid AND ix.relname = e.index_name AND ix.relkind = 'i'
    LEFT JOIN pg_catalog.pg_index i ON i.indexrelid = ix.oid AND i.indrelid = t.oid
    LEFT JOIN LATERAL (
        SELECT array_agg(a.attname::text ORDER BY k.ordinality) AS columns
        FROM unnest(i.indkey) WITH ORDINALITY AS k(attnum, ordinality)
        JOIN pg_catalog.pg_attribute a ON a.attrelid = t.oid AND a.attnum = k.attnum
        WHERE k.ordinality <= i.indnkeyatts
    ) keycols ON true
    LEFT JOIN LATERAL (
        SELECT array_agg(a.attname::text ORDER BY k.ordinality) AS columns
        FROM unnest(i.indkey) WITH ORDINALITY AS k(attnum, ordinality)
        JOIN pg_catalog.pg_attribute a ON a.attrelid = t.oid AND a.attnum = k.attnum
        WHERE k.ordinality > i.indnkeyatts
    ) included ON true
)
SELECT table_name,
       index_name,
       expected_columns,
       actual_key_columns,
       actual_included_columns,
       expected_unique,
       indisunique AS actual_unique,
       indisvalid AS valid,
       indisready AS ready,
       actual_definition,
       CASE
         WHEN table_oid IS NULL AND NOT has_schema_privilege(current_user, 'public', 'USAGE') THEN 'INSUFFICIENT SCHEMA VISIBILITY'
         WHEN table_oid IS NULL THEN 'TABLE NOT FOUND'
         WHEN index_oid IS NULL THEN 'INDEX NOT FOUND'
         WHEN indexed_table_oid IS NULL THEN 'INDEX EXISTS ON A DIFFERENT TABLE'
         WHEN actual_key_columns IS DISTINCT FROM expected_columns OR indisunique IS DISTINCT FROM expected_unique THEN 'DEFINITION MISMATCH'
         WHEN NOT indisvalid OR NOT indisready THEN 'INDEX NOT VALID/READY'
         ELSE 'MATCH'
       END AS verification_status
FROM found
ORDER BY table_name, index_name;

-- 5. Required foreign keys. Compare ordered local and referenced columns, referenced
-- schema/table, and both referential actions, not just the constraint name.
WITH expected_fks(table_name, constraint_name, local_columns, reference_schema,
                  reference_table, reference_columns, expected_delete, expected_update) AS (
    VALUES
        ('MedicalDocument', 'MedicalDocument_patientId_fkey', ARRAY['patientId']::text[], 'public', 'User', ARRAY['id']::text[], 'RESTRICT', 'CASCADE'),
        ('MedicalDocument', 'MedicalDocument_uploaderId_fkey', ARRAY['uploaderId']::text[], 'public', 'User', ARRAY['id']::text[], 'RESTRICT', 'CASCADE'),
        ('MedicalAccessGrant', 'MedicalAccessGrant_patientId_fkey', ARRAY['patientId']::text[], 'public', 'User', ARRAY['id']::text[], 'RESTRICT', 'CASCADE'),
        ('MedicalAccessGrant', 'MedicalAccessGrant_caregiverId_fkey', ARRAY['caregiverId']::text[], 'public', 'User', ARRAY['id']::text[], 'RESTRICT', 'CASCADE'),
        ('DoctorAppointment', 'DoctorAppointment_patientId_fkey', ARRAY['patientId']::text[], 'public', 'User', ARRAY['id']::text[], 'RESTRICT', 'CASCADE')
), found AS (
    SELECT e.*,
           t.oid AS table_oid,
           c.oid AS constraint_oid,
           rn.nspname AS actual_reference_schema,
           rt.relname AS actual_reference_table,
           c.convalidated,
           CASE c.confdeltype WHEN 'a' THEN 'NO ACTION' WHEN 'r' THEN 'RESTRICT' WHEN 'c' THEN 'CASCADE' WHEN 'n' THEN 'SET NULL' WHEN 'd' THEN 'SET DEFAULT' END AS actual_delete,
           CASE c.confupdtype WHEN 'a' THEN 'NO ACTION' WHEN 'r' THEN 'RESTRICT' WHEN 'c' THEN 'CASCADE' WHEN 'n' THEN 'SET NULL' WHEN 'd' THEN 'SET DEFAULT' END AS actual_update,
           pg_catalog.pg_get_constraintdef(c.oid) AS actual_definition,
           localcols.columns AS actual_local_columns,
           refcols.columns AS actual_reference_columns
    FROM expected_fks e
    LEFT JOIN pg_catalog.pg_namespace ns ON ns.nspname = 'public'
    LEFT JOIN pg_catalog.pg_class t
           ON t.relnamespace = ns.oid AND t.relname = e.table_name AND t.relkind IN ('r', 'p')
    LEFT JOIN pg_catalog.pg_constraint c
           ON c.conrelid = t.oid AND c.conname = e.constraint_name AND c.contype = 'f'
    LEFT JOIN pg_catalog.pg_class rt ON rt.oid = c.confrelid
    LEFT JOIN pg_catalog.pg_namespace rn ON rn.oid = rt.relnamespace
    LEFT JOIN LATERAL (
        SELECT array_agg(a.attname::text ORDER BY k.ordinality) AS columns
        FROM unnest(c.conkey) WITH ORDINALITY AS k(attnum, ordinality)
        JOIN pg_catalog.pg_attribute a ON a.attrelid = t.oid AND a.attnum = k.attnum
    ) localcols ON true
    LEFT JOIN LATERAL (
        SELECT array_agg(a.attname::text ORDER BY k.ordinality) AS columns
        FROM unnest(c.confkey) WITH ORDINALITY AS k(attnum, ordinality)
        JOIN pg_catalog.pg_attribute a ON a.attrelid = rt.oid AND a.attnum = k.attnum
    ) refcols ON true
)
SELECT table_name,
       constraint_name,
       local_columns AS expected_local_columns,
       actual_local_columns,
       reference_schema AS expected_reference_schema,
       reference_table AS expected_reference_table,
       reference_columns AS expected_reference_columns,
       actual_reference_schema,
       actual_reference_table,
       actual_reference_columns,
       expected_delete,
       actual_delete,
       expected_update,
       actual_update,
       convalidated AS validated,
       actual_definition,
       CASE
         WHEN table_oid IS NULL AND NOT has_schema_privilege(current_user, 'public', 'USAGE') THEN 'INSUFFICIENT SCHEMA VISIBILITY'
         WHEN table_oid IS NULL THEN 'TABLE NOT FOUND'
         WHEN constraint_oid IS NULL THEN 'FOREIGN KEY NOT FOUND'
         WHEN actual_local_columns IS DISTINCT FROM local_columns
           OR actual_reference_schema IS DISTINCT FROM reference_schema
           OR actual_reference_table IS DISTINCT FROM reference_table
           OR actual_reference_columns IS DISTINCT FROM reference_columns
           OR actual_delete IS DISTINCT FROM expected_delete
           OR actual_update IS DISTINCT FROM expected_update THEN 'DEFINITION MISMATCH'
         WHEN NOT convalidated THEN 'FOREIGN KEY NOT VALIDATED'
         ELSE 'MATCH'
       END AS verification_status
FROM found
ORDER BY table_name, constraint_name;

-- 6. Prisma migration-history columns and records.
-- Metadata is inspected from pg_catalog; history rows are queried dynamically so a
-- missing table or insufficient SELECT privilege is reported without aborting.
WITH expected_columns(column_name, expected_type, expected_nullable) AS (
    VALUES
        ('id', 'text', 'NO'),
        ('checksum', 'text', 'NO'),
        ('finished_at', 'timestamp(3) without time zone', 'YES'),
        ('migration_name', 'text', 'NO'),
        ('logs', 'text', 'YES'),
        ('rolled_back_at', 'timestamp(3) without time zone', 'YES'),
        ('started_at', 'timestamp(3) without time zone', 'NO'),
        ('applied_steps_count', 'integer', 'NO')
), actual AS (
    SELECT a.attname AS column_name,
           pg_catalog.format_type(a.atttypid, a.atttypmod) AS actual_type,
           CASE WHEN a.attnotnull THEN 'NO' ELSE 'YES' END AS actual_nullable
    FROM pg_catalog.pg_class t
    JOIN pg_catalog.pg_namespace n ON n.oid = t.relnamespace
    JOIN pg_catalog.pg_attribute a ON a.attrelid = t.oid
    WHERE n.nspname = 'public' AND t.relname = '_prisma_migrations'
      AND t.relkind IN ('r', 'p') AND a.attnum > 0 AND NOT a.attisdropped
)
SELECT e.column_name,
       e.expected_type,
       a.actual_type,
       e.expected_nullable,
       a.actual_nullable,
       CASE
         WHEN NOT has_schema_privilege(current_user, 'public', 'USAGE') AND a.column_name IS NULL THEN 'INSUFFICIENT SCHEMA VISIBILITY'
         WHEN to_regclass('public."_prisma_migrations"') IS NULL THEN 'TABLE NOT FOUND'
         WHEN a.column_name IS NULL THEN 'COLUMN NOT FOUND'
         WHEN a.actual_type <> e.expected_type OR a.actual_nullable <> e.expected_nullable THEN 'MISMATCH'
         ELSE 'MATCH'
       END AS verification_status
FROM expected_columns e
LEFT JOIN actual a USING (column_name)
ORDER BY e.column_name;

SELECT expected_migration, purpose
FROM (VALUES
    ('20261202000100_initial_schema', 'Core schema'),
    ('20261216000100_caregiver_ecosystem', 'Caregiver ecosystem'),
    ('20261216000200_medical_documents', 'MedicalDocument base table; review-only migration'),
    ('20261217000100_medical_access_grants', 'Granular medical grants'),
    ('20261217000200_doctor_appointments', 'Appointment table'),
    ('20261217000300_medical_document_uploader', 'Uploader identity and patient-owned backfill')
) AS expected(expected_migration, purpose)
ORDER BY expected_migration;

SELECT CASE
         WHEN NOT has_schema_privilege(current_user, 'public', 'USAGE')
           THEN '<insufficient_schema_visibility />'::xml
         WHEN to_regclass('public."_prisma_migrations"') IS NULL
           THEN '<migration_history_table_not_found />'::xml
         WHEN NOT has_table_privilege(current_user, to_regclass('public."_prisma_migrations"'), 'SELECT')
           THEN '<insufficient_select_privilege_on_migration_history />'::xml
         ELSE query_to_xml(
           'SELECT migration_name, checksum, started_at, finished_at, rolled_back_at, applied_steps_count '
           'FROM public."_prisma_migrations" ORDER BY started_at, migration_name',
           false, true, ''
         )
       END AS migration_history_read_only;

COMMIT;
