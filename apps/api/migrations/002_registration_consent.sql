CREATE TABLE muse_auth.registration_consents (
  user_id uuid NOT NULL REFERENCES muse_auth.users(id) ON DELETE CASCADE,
  revision text NOT NULL CHECK (revision='muse-local-terms-v1'),
  accepted_at timestamptz NOT NULL,
  PRIMARY KEY (user_id,revision)
);
REVOKE ALL ON muse_auth.registration_consents FROM PUBLIC, muse_auth_runtime, muse_auth_provisioner;

-- Only the backend can submit a receipt for an authenticated, confirmed subject.
CREATE FUNCTION muse_auth.complete_supabase_registration(
  provider_subject uuid, consent_revision text, consent_accepted_at timestamptz
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE account_id uuid;
BEGIN
  IF consent_revision IS DISTINCT FROM 'muse-local-terms-v1'
    OR consent_accepted_at IS NULL OR consent_accepted_at > clock_timestamp() THEN
    RAISE EXCEPTION 'Valid local registration consent required';
  END IF;
  account_id := muse_auth.provision_supabase_identity(provider_subject);
  INSERT INTO muse_auth.registration_consents(user_id,revision,accepted_at)
    VALUES (account_id,consent_revision,consent_accepted_at)
    ON CONFLICT (user_id,revision) DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION muse_auth.complete_supabase_registration(uuid,text,timestamptz)
  FROM PUBLIC, muse_auth_runtime, muse_auth_provisioner;
GRANT EXECUTE ON FUNCTION muse_auth.complete_supabase_registration(uuid,text,timestamptz)
  TO muse_auth_provisioner;
