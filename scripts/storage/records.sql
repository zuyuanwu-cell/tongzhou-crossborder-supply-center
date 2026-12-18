BEGIN;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
CREATE TABLE IF NOT EXISTS jdy_versions (
 name text NOT NULL, revision uuid NOT NULL, synced_at timestamptz NOT NULL, body json NOT NULL,
 sha256 text NOT NULL, current_version boolean NOT NULL DEFAULT true, saved_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(name,revision), CHECK (body->>'source'='jiandaoyun')
);
CREATE UNIQUE INDEX IF NOT EXISTS jdy_head ON jdy_versions(name) WHERE current_version;
CREATE TABLE IF NOT EXISTS jdy_failures (
 name text PRIMARY KEY, failed_at timestamptz NOT NULL DEFAULT now(), failures bigint NOT NULL DEFAULT 1
);
CREATE OR REPLACE VIEW jdy_rows AS
  SELECT v.name,v.revision,v.synced_at,f.key AS collection,i.ord,i.value AS item
  FROM jdy_versions v CROSS JOIN LATERAL json_each(v.body) f
  CROSS JOIN LATERAL json_array_elements(CASE WHEN json_typeof(f.value)='array' THEN f.value ELSE '[]'::json END)
    WITH ORDINALITY i(value,ord) WHERE v.current_version
  UNION ALL SELECT v.name,v.revision,v.synced_at,'byOrderNo',i.ord,json_build_object('orderNo',i.key,'material',i.value)
    FROM jdy_versions v CROSS JOIN LATERAL json_each(v.body->'byOrderNo') WITH ORDINALITY i(key,value,ord)
    WHERE v.current_version AND v.name='production-materials';
CREATE TABLE IF NOT EXISTS business_documents (
 path text PRIMARY KEY, dataset text NOT NULL, stamp text NOT NULL, sha256 text NOT NULL, bytes bigint NOT NULL,
 modified_at timestamptz NOT NULL, committed_at timestamptz NOT NULL DEFAULT now(), retired_at timestamptz,
 payload bytea NOT NULL, CHECK(bytes>=0)
);
CREATE INDEX IF NOT EXISTS document_group ON business_documents(dataset,modified_at);
CREATE TABLE IF NOT EXISTS business_records (
 path text NOT NULL REFERENCES business_documents(path), collection text NOT NULL,
 item_key text NOT NULL, item json NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(path,collection,item_key)
);
CREATE INDEX IF NOT EXISTS collection_lookup ON business_records(collection,item_key);
CREATE TABLE IF NOT EXISTS record_checks (
 name text PRIMARY KEY, last_ok timestamptz, last_error timestamptz, file_count bigint, changed bigint, failures integer NOT NULL DEFAULT 0
);
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
GRANT SELECT,INSERT,UPDATE,DELETE ON jdy_versions,jdy_failures TO tz_records_runtime;
GRANT SELECT ON jdy_rows TO tz_records_runtime;
GRANT SELECT,INSERT,UPDATE ON business_documents,record_checks TO tz_records_writer;
GRANT SELECT,INSERT,UPDATE,DELETE ON business_records TO tz_records_writer;
CREATE TABLE IF NOT EXISTS user_drafts (
  user_id text NOT NULL, kind text NOT NULL CHECK (kind IN ('launch','demand')),
  version bigint NOT NULL CHECK(version>0), updated_at timestamptz NOT NULL DEFAULT now(),
  body jsonb, PRIMARY KEY(user_id,kind),
  CHECK(body IS NULL OR (jsonb_typeof(body)='object' AND octet_length(body::text)<=131072))
);
GRANT SELECT,INSERT,UPDATE ON user_drafts TO tz_records_runtime;
COMMIT;
