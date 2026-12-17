-- Local schema only. The trusted backend must verify Supabase issuer, audience,
-- signature, expiry and account confirmation before using a subject here.
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname='muse_auth_runtime') THEN
    CREATE ROLE muse_auth_runtime NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname='muse_auth_provisioner') THEN
    CREATE ROLE muse_auth_provisioner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
  IF EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname IN ('muse_auth_runtime','muse_auth_provisioner')
    AND (rolcanlogin OR rolsuper OR rolcreatedb OR rolcreaterole OR rolinherit OR rolbypassrls)) THEN
    RAISE EXCEPTION 'Unsafe existing auth role';
  END IF;
END $$;

CREATE TABLE muse_auth.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email_key bytea UNIQUE CHECK (email_key IS NULL OR octet_length(email_key)=32),
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('member','creator','admin')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','deletion_pending','erased')),
  erased_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  revision integer NOT NULL DEFAULT 0 CHECK (revision>=0)
);
CREATE INDEX ON muse_auth.users(status,id);
CREATE TABLE muse_auth.provider_identities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES muse_auth.users(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider='supabase'),
  subject uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(provider,subject), UNIQUE(user_id,provider)
);
CREATE TABLE muse_auth.profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES muse_auth.users(id) ON DELETE CASCADE,
  handle text UNIQUE CHECK (handle ~ '^[a-z0-9_]{3,32}$'),
  bio text NOT NULL DEFAULT '' CHECK (char_length(bio)<=2000),
  visibility text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','public')),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  revision integer NOT NULL DEFAULT 0 CHECK (revision>=0)
);
CREATE TABLE muse_auth.preferences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES muse_auth.users(id) ON DELETE CASCADE,
  locale text NOT NULL DEFAULT 'system' CHECK (locale IN ('system','th','en')),
  theme text NOT NULL DEFAULT 'system' CHECK (theme IN ('system','light','dark')),
  alerts boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  revision integer NOT NULL DEFAULT 0 CHECK (revision>=0)
);

-- No user ID, email or role parameter: replay cannot link or promote another user.
CREATE FUNCTION muse_auth.provision_supabase_identity(provider_subject uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE account_id uuid; account_status text;
BEGIN
  IF provider_subject IS NULL THEN RAISE EXCEPTION 'Verified subject required'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(provider_subject::text,41001));
  SELECT u.id,u.status INTO account_id,account_status FROM muse_auth.provider_identities i
    JOIN muse_auth.users u ON u.id=i.user_id WHERE i.provider='supabase' AND i.subject=provider_subject;
  IF account_id IS NOT NULL THEN
    IF account_status<>'active' THEN RAISE EXCEPTION 'Account unavailable'; END IF;
    RETURN account_id;
  END IF;
  INSERT INTO muse_auth.users DEFAULT VALUES RETURNING id INTO account_id;
  INSERT INTO muse_auth.profiles(user_id) VALUES(account_id);
  INSERT INTO muse_auth.preferences(user_id) VALUES(account_id);
  INSERT INTO muse_auth.provider_identities(user_id,provider,subject) VALUES(account_id,'supabase',provider_subject);
  RETURN account_id;
END $$;

-- This predicate is server-only and grants no table access or session.
-- Admin still needs a scoped StaffGrant before any moderation capability exists.
CREATE FUNCTION muse_auth.permitted(provider_subject uuid, action text, owner_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
  SELECT CASE WHEN action='public:browse' THEN true ELSE EXISTS (
    SELECT 1 FROM muse_auth.provider_identities i JOIN muse_auth.users u ON u.id=i.user_id
    WHERE i.provider='supabase' AND i.subject=provider_subject AND u.status='active'
    AND u.role IN ('member','creator','admin') AND u.id=owner_id
    AND action IN ('account:read','profile:write','preferences:read','preferences:write')
  ) END
$$;
REVOKE ALL ON ALL TABLES IN SCHEMA muse_auth FROM PUBLIC, muse_auth_runtime, muse_auth_provisioner;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA muse_auth FROM PUBLIC, muse_auth_runtime, muse_auth_provisioner;
GRANT USAGE ON SCHEMA muse_auth TO muse_auth_runtime, muse_auth_provisioner;
GRANT EXECUTE ON FUNCTION muse_auth.provision_supabase_identity(uuid) TO muse_auth_provisioner;
GRANT EXECUTE ON FUNCTION muse_auth.permitted(uuid,text,uuid) TO muse_auth_runtime;
