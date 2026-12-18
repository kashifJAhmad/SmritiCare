-- SmritiCare Medical Help schema reconciliation (PostgreSQL).
-- REVIEW ONLY: do not run until an authorized production preflight, migration-history
-- reconciliation, and verified backup/restore gate have passed.
-- This script never edits public."_prisma_migrations". Do not treat it as a substitute
-- for `prisma migrate deploy` or a reviewed `prisma migrate resolve` plan.
--
-- The only existing-row update is the uploaderId backfill:
-- MedicalDocument.uploaderId = patientId where uploaderId is NULL.

BEGIN;

-- Preflight: require the existing User(id) key and refuse to mutate an existing
-- medical table whose modeled columns/types/nullability/defaults already drift.
DO $preflight$
DECLARE
  table_name text;
  col record;
  actual record;
  expected_columns record;
  user_id_attnum smallint;
  user_pk_ok boolean;
BEGIN
  IF to_regclass('public."User"') IS NULL THEN
    RAISE EXCEPTION 'Preflight stopped: public."User" is missing';
  END IF;

  SELECT a.attnum INTO user_id_attnum
  FROM pg_catalog.pg_attribute a
  WHERE a.attrelid = to_regclass('public."User"')
    AND a.attname = 'id' AND a.attnum > 0 AND NOT a.attisdropped
    AND pg_catalog.format_type(a.atttypid, a.atttypmod) = 'text'
    AND a.attnotnull;
  IF user_id_attnum IS NULL THEN
    RAISE EXCEPTION 'Preflight stopped: public."User"("id") is absent or not text NOT NULL';
  END IF;
  SELECT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint c
    WHERE c.conrelid = to_regclass('public."User"')
      AND c.contype = 'p' AND c.conkey = ARRAY[user_id_attnum]::smallint[]
  ) INTO user_pk_ok;
  IF NOT user_pk_ok THEN
    RAISE EXCEPTION 'Preflight stopped: public."User"("id") is not the primary key';
  END IF;

  FOR table_name IN SELECT unnest(ARRAY['MedicalDocument','MedicalAccessGrant','DoctorAppointment']::text[])
  LOOP
    IF to_regclass(format('public.%I', table_name)) IS NULL THEN
      CONTINUE;
    END IF;

    FOR expected_columns IN
      SELECT * FROM (VALUES
        ('MedicalDocument','id','text','NO','NONE',NULL::text),
        ('MedicalDocument','patientId','text','NO','NONE',NULL::text),
        ('MedicalDocument','title','text','NO','NONE',NULL::text),
        ('MedicalDocument','documentType','text','NO','NONE',NULL::text),
        ('MedicalDocument','doctorName','text','YES','NONE',NULL::text),
        ('MedicalDocument','hospitalName','text','YES','NONE',NULL::text),
        ('MedicalDocument','documentDate','timestamp(3) without time zone','YES','NONE',NULL::text),
        ('MedicalDocument','storageKey','character varying(512)','NO','NONE',NULL::text),
        ('MedicalDocument','mimeType','text','NO','NONE',NULL::text),
        ('MedicalDocument','fileSize','integer','NO','NONE',NULL::text),
        ('MedicalDocument','notes','text','YES','NONE',NULL::text),
        ('MedicalDocument','createdAt','timestamp(3) without time zone','NO','CURRENT_TIMESTAMP','CURRENT_TIMESTAMP'),
        ('MedicalDocument','updatedAt','timestamp(3) without time zone','NO','NONE',NULL::text),
        ('MedicalDocument','deletedAt','timestamp(3) without time zone','YES','NONE',NULL::text),
        ('MedicalAccessGrant','id','text','NO','NONE',NULL::text),
        ('MedicalAccessGrant','patientId','text','NO','NONE',NULL::text),
        ('MedicalAccessGrant','caregiverId','text','NO','NONE',NULL::text),
        ('MedicalAccessGrant','canViewDocuments','boolean','NO','FALSE','false'),
        ('MedicalAccessGrant','canUploadDocuments','boolean','NO','FALSE','false'),
        ('MedicalAccessGrant','canDownloadDocuments','boolean','NO','FALSE','false'),
        ('MedicalAccessGrant','canManageAppointments','boolean','NO','FALSE','false'),
        ('MedicalAccessGrant','canDeleteDocuments','boolean','NO','FALSE','false'),
        ('MedicalAccessGrant','grantedAt','timestamp(3) without time zone','NO','CURRENT_TIMESTAMP','CURRENT_TIMESTAMP'),
        ('MedicalAccessGrant','updatedAt','timestamp(3) without time zone','NO','NONE',NULL::text),
        ('MedicalAccessGrant','revokedAt','timestamp(3) without time zone','YES','NONE',NULL::text),
        ('DoctorAppointment','id','text','NO','NONE',NULL::text),
        ('DoctorAppointment','patientId','text','NO','NONE',NULL::text),
        ('DoctorAppointment','doctorName','text','NO','NONE',NULL::text),
        ('DoctorAppointment','hospitalName','text','YES','NONE',NULL::text),
        ('DoctorAppointment','specialty','text','YES','NONE',NULL::text),
        ('DoctorAppointment','appointmentDate','timestamp(3) without time zone','NO','NONE',NULL::text),
        ('DoctorAppointment','address','text','YES','NONE',NULL::text),
        ('DoctorAppointment','contactNumber','text','YES','NONE',NULL::text),
        ('DoctorAppointment','notes','text','YES','NONE',NULL::text),
        ('DoctorAppointment','status','text','NO','LITERAL','''UPCOMING'''),
        ('DoctorAppointment','createdAt','timestamp(3) without time zone','NO','CURRENT_TIMESTAMP','CURRENT_TIMESTAMP'),
        ('DoctorAppointment','updatedAt','timestamp(3) without time zone','NO','NONE',NULL::text),
        ('DoctorAppointment','deletedAt','timestamp(3) without time zone','YES','NONE',NULL::text)
      ) AS x(model_name,column_name,expected_type,expected_nullable,default_kind,expected_default)
      WHERE x.model_name = table_name
    LOOP
      SELECT a.attnum,
             pg_catalog.format_type(a.atttypid,a.atttypmod) AS actual_type,
             CASE WHEN a.attnotnull THEN 'NO' ELSE 'YES' END AS actual_nullable,
             pg_catalog.pg_get_expr(d.adbin,d.adrelid) AS actual_default
      INTO actual
      FROM pg_catalog.pg_attribute a
      LEFT JOIN pg_catalog.pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
      WHERE a.attrelid=to_regclass(format('public.%I',table_name))
        AND a.attname=expected_columns.column_name
        AND a.attnum>0 AND NOT a.attisdropped;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Preflight stopped: existing public.% is missing modeled column %', table_name, expected_columns.column_name;
      END IF;
      IF actual.actual_type <> expected_columns.expected_type
         OR actual.actual_nullable <> expected_columns.expected_nullable THEN
        RAISE EXCEPTION 'Preflight stopped: existing public.%.% has type/nullability drift', table_name, expected_columns.column_name;
      END IF;

      IF expected_columns.default_kind = 'NONE' AND actual.actual_default IS NOT NULL THEN
        RAISE EXCEPTION 'Preflight stopped: existing public.%.% has an unexpected default', table_name, expected_columns.column_name;
      ELSIF expected_columns.default_kind = 'CURRENT_TIMESTAMP'
        AND lower(regexp_replace(coalesce(actual.actual_default,''),'[()[:space:]]','','g')) NOT IN ('current_timestamp','now') THEN
        RAISE EXCEPTION 'Preflight stopped: existing public.%.% has a different default', table_name, expected_columns.column_name;
      ELSIF expected_columns.default_kind = 'FALSE'
        AND lower(regexp_replace(coalesce(actual.actual_default,''),'::boolean|[()[:space:]]','','g')) <> 'false' THEN
        RAISE EXCEPTION 'Preflight stopped: existing public.%.% has a different default', table_name, expected_columns.column_name;
      ELSIF expected_columns.default_kind = 'LITERAL'
        AND regexp_replace(coalesce(actual.actual_default,''),'::text|[()[:space:]]','','g') <> expected_columns.expected_default THEN
        RAISE EXCEPTION 'Preflight stopped: existing public.%.% has a different default', table_name, expected_columns.column_name;
      END IF;
    END LOOP;

    IF table_name = 'MedicalDocument' THEN
      SELECT pg_catalog.format_type(a.atttypid,a.atttypmod) AS actual_type,
             pg_catalog.pg_get_expr(d.adbin,d.adrelid) AS actual_default
      INTO actual
      FROM pg_catalog.pg_attribute a
      LEFT JOIN pg_catalog.pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
      WHERE a.attrelid=to_regclass('public."MedicalDocument"')
        AND a.attname='uploaderId' AND a.attnum>0 AND NOT a.attisdropped;
      IF FOUND AND (actual.actual_type <> 'text' OR actual.actual_default IS NOT NULL) THEN
        RAISE EXCEPTION 'Preflight stopped: existing MedicalDocument.uploaderId has type/default drift';
      END IF;
    END IF;
  END LOOP;
END
$preflight$;

-- Create a missing MedicalDocument table in its FINAL shape. Existing table data and
-- metadata are not recreated or replaced.
CREATE TABLE IF NOT EXISTS public."MedicalDocument" (
  "id" TEXT NOT NULL,
  "patientId" TEXT NOT NULL,
  "uploaderId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "documentType" TEXT NOT NULL,
  "doctorName" TEXT,
  "hospitalName" TEXT,
  "documentDate" TIMESTAMP(3),
  "storageKey" VARCHAR(512) NOT NULL,
  "mimeType" TEXT NOT NULL,
  "fileSize" INTEGER NOT NULL,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "deletedAt" TIMESTAMP(3),
  CONSTRAINT "MedicalDocument_pkey" PRIMARY KEY ("id")
);

-- Upgrade only the uploader column when an older MedicalDocument base table exists.
-- Existing null uploader values are attributed to their patient; no other field changes.
ALTER TABLE public."MedicalDocument" ADD COLUMN IF NOT EXISTS "uploaderId" TEXT;
UPDATE public."MedicalDocument"
SET "uploaderId" = "patientId"
WHERE "uploaderId" IS NULL;
ALTER TABLE public."MedicalDocument" ALTER COLUMN "uploaderId" SET NOT NULL;

CREATE TABLE IF NOT EXISTS public."MedicalAccessGrant" (
  "id" TEXT NOT NULL,
  "patientId" TEXT NOT NULL,
  "caregiverId" TEXT NOT NULL,
  "canViewDocuments" BOOLEAN NOT NULL DEFAULT false,
  "canUploadDocuments" BOOLEAN NOT NULL DEFAULT false,
  "canDownloadDocuments" BOOLEAN NOT NULL DEFAULT false,
  "canManageAppointments" BOOLEAN NOT NULL DEFAULT false,
  "canDeleteDocuments" BOOLEAN NOT NULL DEFAULT false,
  "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3),
  CONSTRAINT "MedicalAccessGrant_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS public."DoctorAppointment" (
  "id" TEXT NOT NULL,
  "patientId" TEXT NOT NULL,
  "doctorName" TEXT NOT NULL,
  "hospitalName" TEXT,
  "specialty" TEXT,
  "appointmentDate" TIMESTAMP(3) NOT NULL,
  "address" TEXT,
  "contactNumber" TEXT,
  "notes" TEXT,
  "status" TEXT NOT NULL DEFAULT 'UPCOMING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "deletedAt" TIMESTAMP(3),
  CONSTRAINT "DoctorAppointment_pkey" PRIMARY KEY ("id")
);

-- Ensure the Prisma primary keys exist on pre-existing tables. Refuse to rename or
-- replace a different primary key; adding one also safely fails on null/duplicate ids.
DO $primary_keys$
DECLARE
  item record;
  id_attnum smallint;
  existing record;
BEGIN
  FOR item IN SELECT * FROM (VALUES
    ('MedicalDocument','MedicalDocument_pkey'),
    ('MedicalAccessGrant','MedicalAccessGrant_pkey'),
    ('DoctorAppointment','DoctorAppointment_pkey')
  ) AS x(table_name,constraint_name)
  LOOP
    SELECT a.attnum INTO id_attnum FROM pg_catalog.pg_attribute a
    WHERE a.attrelid=to_regclass(format('public.%I',item.table_name))
      AND a.attname='id' AND a.attnum>0 AND NOT a.attisdropped;
    SELECT c.conname,c.conkey INTO existing FROM pg_catalog.pg_constraint c
    WHERE c.conrelid=to_regclass(format('public.%I',item.table_name)) AND c.contype='p';
    IF FOUND THEN
      IF existing.conname<>item.constraint_name OR existing.conkey<>ARRAY[id_attnum]::smallint[] THEN
        RAISE EXCEPTION 'Existing primary key on public.% conflicts with the Prisma model; no replacement attempted',item.table_name;
      END IF;
    ELSE
      EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I PRIMARY KEY ("id")',item.table_name,item.constraint_name);
    END IF;
  END LOOP;
END
$primary_keys$;

-- If an equivalent index already exists under another name, stop before creating
-- a redundant duplicate. A same-named but incorrect index is checked after creation
-- and causes the enclosing transaction to roll back.
DO $preflight_indexes$
DECLARE
  idx record;
  table_oid oid;
  named_oid oid;
BEGIN
  FOR idx IN SELECT * FROM (VALUES
    ('MedicalDocument','MedicalDocument_patientId_deletedAt_createdAt_idx',ARRAY['patientId','deletedAt','createdAt']::text[],false),
    ('MedicalDocument','MedicalDocument_patientId_documentType_documentDate_idx',ARRAY['patientId','documentType','documentDate']::text[],false),
    ('MedicalDocument','MedicalDocument_uploaderId_idx',ARRAY['uploaderId']::text[],false),
    ('MedicalAccessGrant','MedicalAccessGrant_patientId_caregiverId_key',ARRAY['patientId','caregiverId']::text[],true),
    ('MedicalAccessGrant','MedicalAccessGrant_patientId_revokedAt_idx',ARRAY['patientId','revokedAt']::text[],false),
    ('MedicalAccessGrant','MedicalAccessGrant_caregiverId_revokedAt_idx',ARRAY['caregiverId','revokedAt']::text[],false),
    ('DoctorAppointment','DoctorAppointment_patientId_deletedAt_appointmentDate_idx',ARRAY['patientId','deletedAt','appointmentDate']::text[],false),
    ('DoctorAppointment','DoctorAppointment_patientId_status_appointmentDate_idx',ARRAY['patientId','status','appointmentDate']::text[],false)
  ) AS x(table_name,index_name,expected_columns,expected_unique)
  LOOP
    table_oid:=to_regclass(format('public.%I',idx.table_name));
    SELECT c.oid INTO named_oid FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname=idx.index_name AND c.relkind='i';
    IF named_oid IS NULL AND EXISTS (
      SELECT 1 FROM pg_catalog.pg_index i
      WHERE i.indrelid=table_oid AND i.indisunique=idx.expected_unique
        AND (SELECT array_agg(a.attname::text ORDER BY k.ordinality)
             FROM unnest(i.indkey) WITH ORDINALITY k(attnum,ordinality)
             JOIN pg_catalog.pg_attribute a ON a.attrelid=table_oid AND a.attnum=k.attnum
             WHERE k.ordinality<=i.indnkeyatts)=idx.expected_columns
    ) THEN
      RAISE EXCEPTION 'Equivalent index for % exists under a different name; review schema/history before continuing',idx.index_name;
    END IF;
  END LOOP;
END
$preflight_indexes$;

-- Create missing expected indexes. IF NOT EXISTS alone does not validate an existing
-- same-named index; the verification block below checks exact ordered keys/uniqueness.
CREATE INDEX IF NOT EXISTS "MedicalDocument_patientId_deletedAt_createdAt_idx"
  ON public."MedicalDocument" ("patientId","deletedAt","createdAt");
CREATE INDEX IF NOT EXISTS "MedicalDocument_patientId_documentType_documentDate_idx"
  ON public."MedicalDocument" ("patientId","documentType","documentDate");
CREATE INDEX IF NOT EXISTS "MedicalDocument_uploaderId_idx"
  ON public."MedicalDocument" ("uploaderId");
CREATE UNIQUE INDEX IF NOT EXISTS "MedicalAccessGrant_patientId_caregiverId_key"
  ON public."MedicalAccessGrant" ("patientId","caregiverId");
CREATE INDEX IF NOT EXISTS "MedicalAccessGrant_patientId_revokedAt_idx"
  ON public."MedicalAccessGrant" ("patientId","revokedAt");
CREATE INDEX IF NOT EXISTS "MedicalAccessGrant_caregiverId_revokedAt_idx"
  ON public."MedicalAccessGrant" ("caregiverId","revokedAt");
CREATE INDEX IF NOT EXISTS "DoctorAppointment_patientId_deletedAt_appointmentDate_idx"
  ON public."DoctorAppointment" ("patientId","deletedAt","appointmentDate");
CREATE INDEX IF NOT EXISTS "DoctorAppointment_patientId_status_appointmentDate_idx"
  ON public."DoctorAppointment" ("patientId","status","appointmentDate");

-- Add only correctly absent FK constraints. Wrong or differently named equivalent
-- constraints stop the transaction for DBA review rather than being replaced/duplicated.
DO $foreign_keys$
DECLARE
  fk record;
  local_attnum smallint;
  user_id_attnum smallint;
  existing record;
BEGIN
  SELECT a.attnum INTO user_id_attnum
  FROM pg_catalog.pg_attribute a
  WHERE a.attrelid=to_regclass('public."User"') AND a.attname='id'
    AND a.attnum>0 AND NOT a.attisdropped;

  FOR fk IN SELECT * FROM (VALUES
    ('MedicalDocument','MedicalDocument_patientId_fkey','patientId'),
    ('MedicalDocument','MedicalDocument_uploaderId_fkey','uploaderId'),
    ('MedicalAccessGrant','MedicalAccessGrant_patientId_fkey','patientId'),
    ('MedicalAccessGrant','MedicalAccessGrant_caregiverId_fkey','caregiverId'),
    ('DoctorAppointment','DoctorAppointment_patientId_fkey','patientId')
  ) AS x(table_name,constraint_name,local_column)
  LOOP
    SELECT a.attnum INTO local_attnum
    FROM pg_catalog.pg_attribute a
    WHERE a.attrelid=to_regclass(format('public.%I',fk.table_name))
      AND a.attname=fk.local_column AND a.attnum>0 AND NOT a.attisdropped;

    SELECT c.conname,c.conkey,c.confkey,c.confrelid,c.confdeltype,c.confupdtype,c.convalidated
    INTO existing
    FROM pg_catalog.pg_constraint c
    WHERE c.conrelid=to_regclass(format('public.%I',fk.table_name))
      AND c.conname=fk.constraint_name AND c.contype='f';

    IF FOUND THEN
      IF existing.conkey <> ARRAY[local_attnum]::smallint[]
        OR existing.confkey <> ARRAY[user_id_attnum]::smallint[]
        OR existing.confrelid <> to_regclass('public."User"')
        OR existing.confdeltype <> 'r' OR existing.confupdtype <> 'c'
        OR NOT existing.convalidated THEN
        RAISE EXCEPTION 'Existing FK %.% differs from the Prisma relationship; no replacement attempted', fk.table_name, fk.constraint_name;
      END IF;
    ELSE
      IF EXISTS (
        SELECT 1 FROM pg_catalog.pg_constraint c
        WHERE c.conrelid=to_regclass(format('public.%I',fk.table_name))
          AND c.contype='f'
          AND c.conkey @> ARRAY[local_attnum]::smallint[]
      ) THEN
        RAISE EXCEPTION 'Conflicting FK on public.% exists under another name or target; review before proceeding', fk.table_name;
      END IF;
      EXECUTE format(
        'ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES public."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE',
        fk.table_name,fk.constraint_name,fk.local_column
      );
    END IF;
  END LOOP;
END
$foreign_keys$;

-- Stop and roll back if an existing index with the expected name has a different
-- table, ordered key list, uniqueness, or invalid state.
DO $verify_indexes$
DECLARE
  idx record;
  table_oid oid;
  index_oid oid;
  actual_table oid;
  actual_columns text[];
  actual_unique boolean;
  actual_valid boolean;
  actual_ready boolean;
BEGIN
  FOR idx IN SELECT * FROM (VALUES
    ('MedicalDocument','MedicalDocument_patientId_deletedAt_createdAt_idx',ARRAY['patientId','deletedAt','createdAt']::text[],false),
    ('MedicalDocument','MedicalDocument_patientId_documentType_documentDate_idx',ARRAY['patientId','documentType','documentDate']::text[],false),
    ('MedicalDocument','MedicalDocument_uploaderId_idx',ARRAY['uploaderId']::text[],false),
    ('MedicalAccessGrant','MedicalAccessGrant_patientId_caregiverId_key',ARRAY['patientId','caregiverId']::text[],true),
    ('MedicalAccessGrant','MedicalAccessGrant_patientId_revokedAt_idx',ARRAY['patientId','revokedAt']::text[],false),
    ('MedicalAccessGrant','MedicalAccessGrant_caregiverId_revokedAt_idx',ARRAY['caregiverId','revokedAt']::text[],false),
    ('DoctorAppointment','DoctorAppointment_patientId_deletedAt_appointmentDate_idx',ARRAY['patientId','deletedAt','appointmentDate']::text[],false),
    ('DoctorAppointment','DoctorAppointment_patientId_status_appointmentDate_idx',ARRAY['patientId','status','appointmentDate']::text[],false)
  ) AS x(table_name,index_name,expected_columns,expected_unique)
  LOOP
    table_oid := to_regclass(format('public.%I',idx.table_name));
    SELECT c.oid INTO index_oid
    FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname=idx.index_name AND c.relkind='i';
    IF index_oid IS NULL THEN
      IF EXISTS (
        SELECT 1 FROM pg_catalog.pg_index i
        WHERE i.indrelid=table_oid AND i.indisunique=idx.expected_unique
          AND (SELECT array_agg(a.attname::text ORDER BY k.ordinality)
               FROM unnest(i.indkey) WITH ORDINALITY k(attnum,ordinality)
               JOIN pg_catalog.pg_attribute a ON a.attrelid=table_oid AND a.attnum=k.attnum
               WHERE k.ordinality<=i.indnkeyatts) = idx.expected_columns
      ) THEN
        RAISE EXCEPTION 'Equivalent index for % exists under another name; review before creating a duplicate', idx.index_name;
      END IF;
      CONTINUE;
    END IF;

    SELECT i.indrelid,i.indisunique,i.indisvalid,i.indisready,
           (SELECT array_agg(a.attname::text ORDER BY k.ordinality)
            FROM unnest(i.indkey) WITH ORDINALITY k(attnum,ordinality)
            JOIN pg_catalog.pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=k.attnum
            WHERE k.ordinality<=i.indnkeyatts)
    INTO actual_table,actual_unique,actual_valid,actual_ready,actual_columns
    FROM pg_catalog.pg_index i WHERE i.indexrelid=index_oid;
    IF actual_table<>table_oid OR actual_columns IS DISTINCT FROM idx.expected_columns
      OR actual_unique IS DISTINCT FROM idx.expected_unique OR NOT actual_valid OR NOT actual_ready THEN
      RAISE EXCEPTION 'Existing index % differs from the Prisma definition; no replacement attempted',idx.index_name;
    END IF;
  END LOOP;
END
$verify_indexes$;

-- Safe verification: expected columns/types/defaults, table presence, exact index keys,
-- and FK targets/actions. These SELECTs return metadata only, not patient records.
SELECT table_name, object_status
FROM (VALUES ('MedicalDocument'),('MedicalAccessGrant'),('DoctorAppointment')) AS expected(table_name)
CROSS JOIN LATERAL (SELECT CASE WHEN to_regclass(format('public.%I',expected.table_name)) IS NULL
  THEN 'MISSING' ELSE 'PRESENT' END AS object_status) s
ORDER BY table_name;

WITH expected(table_name,column_name,expected_type,expected_nullable) AS (
  VALUES
    ('MedicalDocument','id','text','NO'),('MedicalDocument','patientId','text','NO'),('MedicalDocument','uploaderId','text','NO'),
    ('MedicalDocument','title','text','NO'),('MedicalDocument','documentType','text','NO'),('MedicalDocument','doctorName','text','YES'),
    ('MedicalDocument','hospitalName','text','YES'),('MedicalDocument','documentDate','timestamp(3) without time zone','YES'),
    ('MedicalDocument','storageKey','character varying(512)','NO'),('MedicalDocument','mimeType','text','NO'),('MedicalDocument','fileSize','integer','NO'),
    ('MedicalDocument','notes','text','YES'),('MedicalDocument','createdAt','timestamp(3) without time zone','NO'),('MedicalDocument','updatedAt','timestamp(3) without time zone','NO'),('MedicalDocument','deletedAt','timestamp(3) without time zone','YES'),
    ('MedicalAccessGrant','id','text','NO'),('MedicalAccessGrant','patientId','text','NO'),('MedicalAccessGrant','caregiverId','text','NO'),
    ('MedicalAccessGrant','canViewDocuments','boolean','NO'),('MedicalAccessGrant','canUploadDocuments','boolean','NO'),('MedicalAccessGrant','canDownloadDocuments','boolean','NO'),
    ('MedicalAccessGrant','canManageAppointments','boolean','NO'),('MedicalAccessGrant','canDeleteDocuments','boolean','NO'),('MedicalAccessGrant','grantedAt','timestamp(3) without time zone','NO'),
    ('MedicalAccessGrant','updatedAt','timestamp(3) without time zone','NO'),('MedicalAccessGrant','revokedAt','timestamp(3) without time zone','YES'),
    ('DoctorAppointment','id','text','NO'),('DoctorAppointment','patientId','text','NO'),('DoctorAppointment','doctorName','text','NO'),
    ('DoctorAppointment','hospitalName','text','YES'),('DoctorAppointment','specialty','text','YES'),('DoctorAppointment','appointmentDate','timestamp(3) without time zone','NO'),
    ('DoctorAppointment','address','text','YES'),('DoctorAppointment','contactNumber','text','YES'),('DoctorAppointment','notes','text','YES'),('DoctorAppointment','status','text','NO'),
    ('DoctorAppointment','createdAt','timestamp(3) without time zone','NO'),('DoctorAppointment','updatedAt','timestamp(3) without time zone','NO'),('DoctorAppointment','deletedAt','timestamp(3) without time zone','YES')
), actual AS (
  SELECT t.relname AS table_name,a.attname AS column_name,pg_catalog.format_type(a.atttypid,a.atttypmod) AS actual_type,
    CASE WHEN a.attnotnull THEN 'NO' ELSE 'YES' END AS actual_nullable,pg_catalog.pg_get_expr(d.adbin,d.adrelid) AS actual_default
  FROM pg_catalog.pg_class t JOIN pg_catalog.pg_namespace n ON n.oid=t.relnamespace
  JOIN pg_catalog.pg_attribute a ON a.attrelid=t.oid LEFT JOIN pg_catalog.pg_attrdef d ON d.adrelid=t.oid AND d.adnum=a.attnum
  WHERE n.nspname='public' AND t.relname IN ('MedicalDocument','MedicalAccessGrant','DoctorAppointment')
    AND t.relkind IN ('r','p') AND a.attnum>0 AND NOT a.attisdropped
)
SELECT e.table_name,e.column_name,e.expected_type,a.actual_type,e.expected_nullable,a.actual_nullable,a.actual_default,
  CASE WHEN a.column_name IS NULL THEN 'MISSING'
       WHEN e.expected_type<>a.actual_type OR e.expected_nullable<>a.actual_nullable THEN 'MISMATCH'
       ELSE 'PRESENT' END AS verification_status
FROM expected e LEFT JOIN actual a USING(table_name,column_name)
ORDER BY e.table_name,e.column_name;

WITH expected(table_name,column_name,expected_default_kind,expected_default) AS (
  VALUES
    ('MedicalDocument','createdAt','CURRENT_TIMESTAMP','CURRENT_TIMESTAMP'),
    ('MedicalAccessGrant','canViewDocuments','FALSE','false'),
    ('MedicalAccessGrant','canUploadDocuments','FALSE','false'),
    ('MedicalAccessGrant','canDownloadDocuments','FALSE','false'),
    ('MedicalAccessGrant','canManageAppointments','FALSE','false'),
    ('MedicalAccessGrant','canDeleteDocuments','FALSE','false'),
    ('MedicalAccessGrant','grantedAt','CURRENT_TIMESTAMP','CURRENT_TIMESTAMP'),
    ('DoctorAppointment','status','LITERAL','''UPCOMING'''),
    ('DoctorAppointment','createdAt','CURRENT_TIMESTAMP','CURRENT_TIMESTAMP')
), actual AS (
  SELECT t.relname AS table_name,a.attname AS column_name,pg_catalog.pg_get_expr(d.adbin,d.adrelid) AS actual_default
  FROM pg_catalog.pg_class t JOIN pg_catalog.pg_namespace n ON n.oid=t.relnamespace
  JOIN pg_catalog.pg_attribute a ON a.attrelid=t.oid
  LEFT JOIN pg_catalog.pg_attrdef d ON d.adrelid=t.oid AND d.adnum=a.attnum
  WHERE n.nspname='public' AND t.relname IN ('MedicalDocument','MedicalAccessGrant','DoctorAppointment')
    AND t.relkind IN ('r','p') AND a.attnum>0 AND NOT a.attisdropped
)
SELECT e.table_name,e.column_name,e.expected_default,a.actual_default,
  CASE
    WHEN a.column_name IS NULL THEN 'COLUMN MISSING'
    WHEN e.expected_default_kind='CURRENT_TIMESTAMP'
      AND lower(regexp_replace(coalesce(a.actual_default,''),'[()[:space:]]','','g')) IN ('current_timestamp','now') THEN 'MATCH'
    WHEN e.expected_default_kind='FALSE'
      AND lower(regexp_replace(coalesce(a.actual_default,''),'::boolean|[()[:space:]]','','g'))='false' THEN 'MATCH'
    WHEN e.expected_default_kind='LITERAL'
      AND regexp_replace(coalesce(a.actual_default,''),'::text|[()[:space:]]','','g')=e.expected_default THEN 'MATCH'
    ELSE 'DEFAULT MISMATCH'
  END AS verification_status
FROM expected e LEFT JOIN actual a USING(table_name,column_name)
ORDER BY e.table_name,e.column_name;

WITH expected(table_name,index_name,expected_columns,expected_unique) AS (
  VALUES
    ('MedicalDocument','MedicalDocument_patientId_deletedAt_createdAt_idx',ARRAY['patientId','deletedAt','createdAt']::text[],false),
    ('MedicalDocument','MedicalDocument_patientId_documentType_documentDate_idx',ARRAY['patientId','documentType','documentDate']::text[],false),
    ('MedicalDocument','MedicalDocument_uploaderId_idx',ARRAY['uploaderId']::text[],false),
    ('MedicalAccessGrant','MedicalAccessGrant_patientId_caregiverId_key',ARRAY['patientId','caregiverId']::text[],true),
    ('MedicalAccessGrant','MedicalAccessGrant_patientId_revokedAt_idx',ARRAY['patientId','revokedAt']::text[],false),
    ('MedicalAccessGrant','MedicalAccessGrant_caregiverId_revokedAt_idx',ARRAY['caregiverId','revokedAt']::text[],false),
    ('DoctorAppointment','DoctorAppointment_patientId_deletedAt_appointmentDate_idx',ARRAY['patientId','deletedAt','appointmentDate']::text[],false),
    ('DoctorAppointment','DoctorAppointment_patientId_status_appointmentDate_idx',ARRAY['patientId','status','appointmentDate']::text[],false)
), actual AS (
  SELECT t.relname AS table_name,ix.relname AS index_name,i.indisunique,i.indisvalid,i.indisready,
    (SELECT array_agg(a.attname::text ORDER BY k.ordinality) FROM unnest(i.indkey) WITH ORDINALITY k(attnum,ordinality)
     JOIN pg_catalog.pg_attribute a ON a.attrelid=t.oid AND a.attnum=k.attnum WHERE k.ordinality<=i.indnkeyatts) AS actual_columns
  FROM pg_catalog.pg_index i JOIN pg_catalog.pg_class t ON t.oid=i.indrelid JOIN pg_catalog.pg_class ix ON ix.oid=i.indexrelid
  JOIN pg_catalog.pg_namespace n ON n.oid=t.relnamespace WHERE n.nspname='public'
)
SELECT e.table_name,e.index_name,e.expected_columns,a.actual_columns,e.expected_unique,a.indisunique AS actual_unique,a.indisvalid,a.indisready,
  CASE WHEN a.index_name IS NULL THEN 'MISSING'
       WHEN e.expected_columns IS DISTINCT FROM a.actual_columns OR e.expected_unique IS DISTINCT FROM a.indisunique THEN 'MISMATCH'
       WHEN NOT a.indisvalid OR NOT a.indisready THEN 'INVALID'
       ELSE 'PRESENT' END AS verification_status
FROM expected e LEFT JOIN actual a USING(table_name,index_name) ORDER BY e.table_name,e.index_name;

WITH expected(table_name,constraint_name,local_column,delete_action,update_action) AS (
  VALUES
    ('MedicalDocument','MedicalDocument_patientId_fkey','patientId','RESTRICT','CASCADE'),
    ('MedicalDocument','MedicalDocument_uploaderId_fkey','uploaderId','RESTRICT','CASCADE'),
    ('MedicalAccessGrant','MedicalAccessGrant_patientId_fkey','patientId','RESTRICT','CASCADE'),
    ('MedicalAccessGrant','MedicalAccessGrant_caregiverId_fkey','caregiverId','RESTRICT','CASCADE'),
    ('DoctorAppointment','DoctorAppointment_patientId_fkey','patientId','RESTRICT','CASCADE')
), actual AS (
  SELECT t.relname AS table_name,c.conname AS constraint_name,la.attname AS local_column,
    rn.nspname AS referenced_schema,rt.relname AS referenced_table,ra.attname AS referenced_column,
    CASE c.confdeltype WHEN 'a' THEN 'NO ACTION' WHEN 'r' THEN 'RESTRICT' WHEN 'c' THEN 'CASCADE' WHEN 'n' THEN 'SET NULL' WHEN 'd' THEN 'SET DEFAULT' END AS delete_action,
    CASE c.confupdtype WHEN 'a' THEN 'NO ACTION' WHEN 'r' THEN 'RESTRICT' WHEN 'c' THEN 'CASCADE' WHEN 'n' THEN 'SET NULL' WHEN 'd' THEN 'SET DEFAULT' END AS update_action,c.convalidated
  FROM pg_catalog.pg_constraint c JOIN pg_catalog.pg_class t ON t.oid=c.conrelid
  JOIN pg_catalog.pg_namespace n ON n.oid=t.relnamespace
  JOIN pg_catalog.pg_class rt ON rt.oid=c.confrelid JOIN pg_catalog.pg_namespace rn ON rn.oid=rt.relnamespace
  JOIN pg_catalog.pg_attribute la ON la.attrelid=t.oid AND la.attnum=c.conkey[1]
  JOIN pg_catalog.pg_attribute ra ON ra.attrelid=rt.oid AND ra.attnum=c.confkey[1]
  WHERE n.nspname='public' AND c.contype='f'
)
SELECT e.table_name,e.constraint_name,e.local_column AS expected_local_column,a.local_column AS actual_local_column,
  'public' AS expected_reference_schema,'User' AS expected_reference_table,'id' AS expected_reference_column,
  a.referenced_schema,a.referenced_table,a.referenced_column,e.delete_action AS expected_delete,a.delete_action,
  e.update_action AS expected_update,a.update_action,a.convalidated,
  CASE WHEN a.constraint_name IS NULL THEN 'MISSING'
       WHEN a.local_column<>e.local_column OR a.referenced_schema<>'public' OR a.referenced_table<>'User' OR a.referenced_column<>'id'
         OR a.delete_action<>e.delete_action OR a.update_action<>e.update_action THEN 'MISMATCH'
       WHEN NOT a.convalidated THEN 'NOT VALIDATED'
       ELSE 'PRESENT' END AS verification_status
FROM expected e LEFT JOIN actual a USING(table_name,constraint_name) ORDER BY e.table_name,e.constraint_name;

-- Report extra modeled-table columns without dropping them. Extra legacy/custom
-- columns can be reviewed later; this migration preserves them by design.
WITH expected(table_name,column_name) AS (
  VALUES
    ('MedicalDocument','id'),('MedicalDocument','patientId'),('MedicalDocument','uploaderId'),('MedicalDocument','title'),('MedicalDocument','documentType'),
    ('MedicalDocument','doctorName'),('MedicalDocument','hospitalName'),('MedicalDocument','documentDate'),('MedicalDocument','storageKey'),('MedicalDocument','mimeType'),
    ('MedicalDocument','fileSize'),('MedicalDocument','notes'),('MedicalDocument','createdAt'),('MedicalDocument','updatedAt'),('MedicalDocument','deletedAt'),
    ('MedicalAccessGrant','id'),('MedicalAccessGrant','patientId'),('MedicalAccessGrant','caregiverId'),('MedicalAccessGrant','canViewDocuments'),
    ('MedicalAccessGrant','canUploadDocuments'),('MedicalAccessGrant','canDownloadDocuments'),('MedicalAccessGrant','canManageAppointments'),('MedicalAccessGrant','canDeleteDocuments'),
    ('MedicalAccessGrant','grantedAt'),('MedicalAccessGrant','updatedAt'),('MedicalAccessGrant','revokedAt'),
    ('DoctorAppointment','id'),('DoctorAppointment','patientId'),('DoctorAppointment','doctorName'),('DoctorAppointment','hospitalName'),('DoctorAppointment','specialty'),
    ('DoctorAppointment','appointmentDate'),('DoctorAppointment','address'),('DoctorAppointment','contactNumber'),('DoctorAppointment','notes'),('DoctorAppointment','status'),
    ('DoctorAppointment','createdAt'),('DoctorAppointment','updatedAt'),('DoctorAppointment','deletedAt')
)
SELECT t.relname AS table_name,a.attname AS extra_column
FROM pg_catalog.pg_class t JOIN pg_catalog.pg_namespace n ON n.oid=t.relnamespace
JOIN pg_catalog.pg_attribute a ON a.attrelid=t.oid
LEFT JOIN expected e ON e.table_name=t.relname AND e.column_name=a.attname
WHERE n.nspname='public' AND t.relname IN ('MedicalDocument','MedicalAccessGrant','DoctorAppointment')
  AND t.relkind IN ('r','p') AND a.attnum>0 AND NOT a.attisdropped AND e.column_name IS NULL
ORDER BY t.relname,a.attnum;

-- Read-only migration history check. No INSERT/UPDATE is performed on this table.
-- query_to_xml handles a missing/inaccessible history table without aborting the DDL
-- transaction; the caller must review all returned names/statuses before any rollout.
SELECT CASE
  WHEN to_regclass('public."_prisma_migrations"') IS NULL
    THEN '<migration_history_table_missing_or_not_visible />'::xml
  WHEN NOT has_table_privilege(current_user,to_regclass('public."_prisma_migrations"'),'SELECT')
    THEN '<insufficient_select_privilege_on_migration_history />'::xml
  ELSE query_to_xml(
    'SELECT migration_name,checksum,started_at,finished_at,rolled_back_at,applied_steps_count FROM public."_prisma_migrations" ORDER BY started_at,migration_name',
    false,true,''
  )
END AS migration_history_read_only;

COMMIT;
