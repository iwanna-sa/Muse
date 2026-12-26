-- One resumable idea per creator. Submitted versions remain private for moderation.
CREATE TABLE muse_content.idea_work (
  post_id uuid PRIMARY KEY REFERENCES muse_content.posts ON DELETE CASCADE,
  creator_id uuid NOT NULL REFERENCES muse_auth.users ON DELETE CASCADE,
  submitted_at timestamptz
);
CREATE UNIQUE INDEX current_idea_work ON muse_content.idea_work(creator_id) WHERE submitted_at IS NULL;
CREATE INDEX idea_review_queue ON muse_content.idea_work(submitted_at,post_id) WHERE submitted_at IS NOT NULL;
-- Preserve CP5.2's ownership rules and freeze media as soon as a draft enters review.
ALTER FUNCTION muse_auth.owns_media_slot(uuid,uuid,uuid,integer,integer) RENAME TO owns_unsubmitted_media_base;
REVOKE EXECUTE ON FUNCTION muse_auth.owns_unsubmitted_media_base(uuid,uuid,uuid,integer,integer) FROM muse_auth_runtime;
CREATE FUNCTION muse_auth.owns_media_slot(subject_id uuid, owner_id uuid, post_key uuid, ver integer, pos integer)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT muse_auth.owns_unsubmitted_media_base(subject_id,owner_id,post_key,ver,pos) AND
 NOT EXISTS (SELECT FROM muse_content.idea_work WHERE post_id=post_key AND (submitted_at IS NOT NULL OR pos<>0))
$$;
REVOKE ALL ON FUNCTION muse_auth.owns_media_slot(uuid,uuid,uuid,integer,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION muse_auth.owns_media_slot(uuid,uuid,uuid,integer,integer) TO muse_auth_runtime;

CREATE FUNCTION muse_auth.idea_editor(sub uuid, owner_id uuid, op text, data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE pid uuid; ver integer; has_image boolean; media_old uuid; media_new uuid;
BEGIN
  PERFORM FROM muse_auth.users WHERE id=owner_id AND status='active' FOR UPDATE;
  IF NOT FOUND OR NOT muse_auth.permitted(sub,'account:read',owner_id) THEN RETURN '{"error":"session_expired"}'; END IF;
  IF op NOT IN ('read','save','submit','remove-image') THEN RETURN '{"error":"invalid_input"}'; END IF;
  SELECT p.id,p.current_version INTO pid,ver FROM muse_content.idea_work w JOIN muse_content.posts p ON p.id=w.post_id
    WHERE w.creator_id=owner_id AND w.submitted_at IS NULL AND p.status='draft' FOR UPDATE OF p;
  IF op='read' AND pid IS NULL THEN RETURN '{"draft":null}'; END IF;
  IF op<>'read' AND (pid IS DISTINCT FROM (data->>'id')::uuid OR coalesce(ver,0) IS DISTINCT FROM (data->>'version')::int) THEN
    IF op='submit' AND EXISTS (SELECT FROM muse_content.idea_work w JOIN muse_content.posts p ON p.id=w.post_id
      WHERE w.creator_id=owner_id AND p.id=(data->>'id')::uuid AND p.current_version=(data->>'version')::int
      AND w.submitted_at IS NOT NULL) THEN RETURN '{"submitted":true}'; END IF;
    RETURN '{"error":"conflict"}';
  END IF;
  IF op IN ('save','remove-image') THEN
    IF pid IS NULL THEN
      IF op<>'save' THEN RETURN '{"error":"conflict"}'; END IF;
      INSERT INTO muse_content.posts(creator_id,kind) VALUES(owner_id,'idea') RETURNING id INTO pid;
      INSERT INTO muse_content.idea_work(post_id,creator_id) VALUES(pid,owner_id);
    END IF;
    IF op='save' THEN
      INSERT INTO muse_content.post_versions(post_id,version,title,description,rights,credit)
        VALUES(pid,coalesce(ver,0)+1,data->>'title',data->>'description',
          CASE WHEN (data->>'original')::boolean THEN 'original' ELSE 'unverified' END,data->>'credit');
      SELECT m.id INTO media_old FROM muse_content.media m WHERE m.post_id=pid AND m.version=ver AND m.position=0 AND m.scan_state='cleared';
      IF media_old IS NOT NULL THEN
        INSERT INTO muse_content.media(post_id,version,position,scan_state) VALUES(pid,ver+1,0,'cleared') RETURNING id INTO media_new;
        INSERT INTO muse_content.local_images SELECT media_new,preview,thumbnail FROM muse_content.local_images WHERE media_id=media_old;
      END IF;
    ELSE
      INSERT INTO muse_content.post_versions(post_id,version,title,description,rights,credit)
        SELECT pid,ver+1,v.title,v.description,v.rights,v.credit FROM muse_content.post_versions v WHERE v.post_id=pid AND v.version=ver;
    END IF;
    ver:=coalesce(ver,0)+1;
    UPDATE muse_content.posts SET current_version=ver WHERE id=pid;
  END IF;
  SELECT EXISTS (SELECT FROM muse_content.media m JOIN muse_content.local_images i ON i.media_id=m.id
    WHERE m.post_id=pid AND m.version=ver AND m.position=0 AND m.scan_state='cleared') INTO has_image;
  IF op='submit' THEN
    IF NOT has_image OR NOT EXISTS (SELECT FROM muse_content.post_versions v WHERE v.post_id=pid AND v.version=ver
        AND v.rights='original' AND v.credit ~ '[^[:space:]]') THEN RETURN '{"error":"incomplete"}'; END IF;
    UPDATE muse_content.idea_work SET submitted_at=now() WHERE post_id=pid;
    RETURN '{"submitted":true}';
  END IF;
  RETURN (SELECT jsonb_build_object('draft',jsonb_build_object('id',pid,'version',ver,'hasImage',has_image,
      'title',v.title,'description',v.description,'credit',v.credit,'original',v.rights='original'))
    FROM muse_content.post_versions v WHERE v.post_id=pid AND v.version=ver);
END $$;
REVOKE ALL ON FUNCTION muse_auth.idea_editor(uuid,uuid,text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION muse_auth.idea_editor(uuid,uuid,text,jsonb) TO muse_auth_runtime;
