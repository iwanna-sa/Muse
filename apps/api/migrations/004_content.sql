-- Metadata only; publication and upload services get their grants in later checkpoints.
CREATE SCHEMA muse_content;
REVOKE ALL ON SCHEMA muse_content FROM PUBLIC;

CREATE TABLE muse_content.posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES muse_auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('idea','case_study','template')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','removed')),
  visibility text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','public')),
  current_version integer NOT NULL DEFAULT 1 CHECK (current_version >= 1),
  published_at timestamptz(3),
  CHECK (status <> 'published' OR published_at IS NOT NULL),
  CHECK (published_at IS NULL OR isfinite(published_at))
);
CREATE INDEX posts_by_creator ON muse_content.posts(creator_id,id);
CREATE INDEX discover_order ON muse_content.posts(published_at DESC,id DESC)
  WHERE status='published' AND visibility='public';

CREATE TABLE muse_content.post_versions (
  post_id uuid NOT NULL REFERENCES muse_content.posts(id) ON DELETE CASCADE,
  version integer NOT NULL CHECK (version > 0),
  title text NOT NULL CHECK (title ~ '[^[:space:]]' AND char_length(title) <= 160),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 8000),
  rights text NOT NULL DEFAULT 'unverified' CHECK (rights IN ('unverified','original','licensed')),
  credit text NOT NULL DEFAULT '' CHECK (char_length(credit) <= 250),
  source_url text CHECK (source_url ~ '^https://[^/[:space:]]+([^[:space:]]*)$' AND char_length(source_url) <= 2048),
  license_reference text CHECK (btrim(license_reference) <> '' AND char_length(license_reference) <= 500),
  allow_download boolean NOT NULL DEFAULT false,
  allow_remix boolean NOT NULL DEFAULT false,
  review text NOT NULL DEFAULT 'pending' CHECK (review IN ('pending','approved','rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(post_id,version),
  CHECK (rights <> 'unverified' OR (NOT allow_download AND NOT allow_remix)),
  CHECK (rights <> 'licensed' OR (source_url IS NOT NULL AND license_reference IS NOT NULL AND btrim(credit) <> ''))
);
-- Editorial decisions can change; edits to content or rights require another version.
CREATE FUNCTION muse_content.protect_version() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  IF (to_jsonb(NEW) - 'review') IS DISTINCT FROM (to_jsonb(OLD) - 'review') THEN
    RAISE EXCEPTION 'Create a new content version';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER protect_version BEFORE UPDATE ON muse_content.post_versions
  FOR EACH ROW EXECUTE FUNCTION muse_content.protect_version();

ALTER TABLE muse_content.posts ADD FOREIGN KEY (id,current_version)
  REFERENCES muse_content.post_versions(post_id,version) DEFERRABLE INITIALLY DEFERRED;

CREATE TABLE muse_content.media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL,
  version integer NOT NULL,
  position integer NOT NULL CHECK (position >= 0),
  storage_key uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  alt_text text NOT NULL DEFAULT '' CHECK (char_length(alt_text) <= 500),
  scan_state text NOT NULL DEFAULT 'pending' CHECK (scan_state IN ('pending','cleared','rejected')),
  UNIQUE (post_id,version,position),
  FOREIGN KEY (post_id,version) REFERENCES muse_content.post_versions ON DELETE CASCADE
);
CREATE TABLE muse_content.tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL UNIQUE CHECK (label=btrim(label) AND char_length(label) BETWEEN 1 AND 64)
);
CREATE TABLE muse_content.post_tags (
  post_id uuid NOT NULL,
  version integer NOT NULL,
  tag_id uuid NOT NULL REFERENCES muse_content.tags,
  PRIMARY KEY(post_id,version,tag_id),
  FOREIGN KEY (post_id,version) REFERENCES muse_content.post_versions ON DELETE CASCADE
);

-- Keep the feed order stable across edits; every new publication starts on the server clock.
CREATE FUNCTION muse_content.set_publication_time() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  IF TG_OP='UPDATE' THEN
    IF NEW.id <> OLD.id OR NEW.creator_id <> OLD.creator_id OR NEW.current_version < OLD.current_version THEN
      RAISE EXCEPTION 'Content identity and version must be stable';
    END IF;
    NEW.published_at := OLD.published_at;
  ELSE
    NEW.published_at := NULL;
  END IF;
  IF NEW.status='published' AND NEW.published_at IS NULL THEN
    NEW.published_at := statement_timestamp();
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER set_publication_time BEFORE INSERT OR UPDATE ON muse_content.posts
  FOR EACH ROW EXECUTE FUNCTION muse_content.set_publication_time();

-- Only this projection is intended for future Discover reads. Proof, object keys and unreviewed data stay private.
CREATE VIEW muse_content.discover_cards AS
SELECT p.id, p.creator_id, p.kind, v.title, v.version, p.published_at
  FROM muse_content.posts p
  JOIN muse_content.post_versions v ON (v.post_id,v.version)=(p.id,p.current_version)
  JOIN muse_auth.users u ON u.id=p.creator_id
 WHERE p.status='published' AND p.visibility='public' AND u.status='active'
   AND v.review='approved' AND v.rights IN ('original','licensed')
   AND NOT EXISTS (SELECT FROM muse_content.media m WHERE (m.post_id,m.version)=(v.post_id,v.version)
                    AND m.scan_state <> 'cleared');

REVOKE ALL ON ALL TABLES IN SCHEMA muse_content FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA muse_content FROM PUBLIC;
