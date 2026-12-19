-- Existing accounts retain private defaults. The runtime role gets only the
-- verified-owner functions below, never raw profile or preference table access.
ALTER TABLE muse_auth.profiles
  ADD COLUMN display_name text NOT NULL DEFAULT '' CHECK (char_length(display_name)<=80),
  ADD COLUMN interests text[] NOT NULL DEFAULT '{}' CHECK (
    cardinality(interests)<=6 AND array_position(interests,NULL) IS NULL
    AND interests <@ ARRAY['mobile','web','minimal','editorial','productivity','health']::text[]
  ),
  ADD COLUMN onboarding_complete boolean NOT NULL DEFAULT false;

CREATE FUNCTION muse_auth.profile_snapshot(owner_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = pg_catalog, pg_temp AS $$
  SELECT jsonb_build_object('status','ok','profile',jsonb_build_object(
    'revision',p.revision,'displayName',p.display_name,'handle',coalesce(p.handle,''),
    'bio',p.bio,'visibility',p.visibility,'interests',p.interests,
    'onboardingComplete',p.onboarding_complete,'locale',f.locale,'theme',f.theme,'alerts',f.alerts))
  FROM muse_auth.profiles p JOIN muse_auth.preferences f USING (user_id)
  WHERE p.user_id=owner_id
$$;

CREATE FUNCTION muse_auth.read_account_profile(provider_subject uuid, owner_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
  SELECT CASE WHEN muse_auth.permitted(provider_subject,'account:read',owner_id)
    THEN muse_auth.profile_snapshot(owner_id)
    ELSE jsonb_build_object('error','session_expired') END
$$;

CREATE FUNCTION muse_auth.update_account_profile(provider_subject uuid, owner_id uuid, payload jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE current_revision integer;
DECLARE items text[];
BEGIN
  -- Lock active account identity against concurrent changes to its status.
  PERFORM u.id FROM muse_auth.users u JOIN muse_auth.provider_identities i ON i.user_id=u.id
    WHERE u.id=owner_id AND i.subject=provider_subject AND i.provider='supabase' AND u.status='active'
    FOR UPDATE OF u;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','session_expired'); END IF;
  SELECT revision INTO current_revision FROM muse_auth.profiles WHERE user_id=owner_id FOR UPDATE;
  IF current_revision IS NULL THEN RETURN jsonb_build_object('error','unavailable'); END IF;
  IF current_revision IS DISTINCT FROM (payload->>'revision')::integer
    THEN RETURN jsonb_build_object('error','conflict'); END IF;
  IF current_revision>=2147483646 THEN RETURN jsonb_build_object('error','unavailable'); END IF;
  SELECT coalesce(array_agg(value ORDER BY ordinal),'{}') INTO items
    FROM jsonb_array_elements_text(payload->'interests') WITH ORDINALITY AS element(value,ordinal);
  IF cardinality(items)<>(SELECT count(DISTINCT value) FROM unnest(items) AS element(value))
    THEN RETURN jsonb_build_object('error','invalid_input'); END IF;
  IF char_length(payload->>'bio')>500 THEN RETURN jsonb_build_object('error','invalid_input'); END IF;

  UPDATE muse_auth.profiles SET display_name=payload->>'displayName',
    handle=nullif(payload->>'handle',''),bio=payload->>'bio',visibility=payload->>'visibility',
    interests=items,onboarding_complete=(payload->>'onboardingComplete')::boolean,
    revision=current_revision+1,updated_at=clock_timestamp()
    WHERE user_id=owner_id;
  UPDATE muse_auth.preferences SET locale=payload->>'locale',theme=payload->>'theme',
    alerts=(payload->>'alerts')::boolean,revision=revision+1,updated_at=clock_timestamp()
    WHERE user_id=owner_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Account preferences missing'; END IF;
  RETURN muse_auth.profile_snapshot(owner_id);
EXCEPTION WHEN unique_violation THEN
  RETURN jsonb_build_object('error','handle_taken');
WHEN check_violation OR not_null_violation OR invalid_text_representation THEN
  RETURN jsonb_build_object('error','invalid_input');
END $$;

REVOKE ALL ON FUNCTION muse_auth.profile_snapshot(uuid) FROM PUBLIC, muse_auth_runtime, muse_auth_provisioner;
REVOKE ALL ON FUNCTION muse_auth.read_account_profile(uuid,uuid), muse_auth.update_account_profile(uuid,uuid,jsonb)
  FROM PUBLIC, muse_auth_runtime, muse_auth_provisioner;
GRANT EXECUTE ON FUNCTION muse_auth.read_account_profile(uuid,uuid), muse_auth.update_account_profile(uuid,uuid,jsonb)
  TO muse_auth_runtime;
