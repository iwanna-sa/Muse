-- Only derived WebP images are retained. The original upload never enters the database.
CREATE TABLE muse_content.local_images (
  media_id uuid PRIMARY KEY REFERENCES muse_content.media(id) ON DELETE CASCADE,
  preview bytea NOT NULL CHECK (octet_length(preview) BETWEEN 1 AND 8388608),
  thumbnail bytea NOT NULL CHECK (octet_length(thumbnail) BETWEEN 1 AND 524288)
);
CREATE FUNCTION muse_auth.owns_media_slot(subject_id uuid, owner_id uuid, post_key uuid, ver integer, pos integer)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT pos BETWEEN 0 AND 7 AND muse_auth.permitted(subject_id,'account:read',owner_id)
    AND EXISTS (SELECT FROM muse_content.posts p JOIN muse_content.post_versions v ON (v.post_id,v.version)=(p.id,p.current_version)
      WHERE p.id=post_key AND p.creator_id=owner_id AND p.current_version=ver AND p.status='draft'
      AND p.published_at IS NULL AND v.review='pending')
$$;
CREATE FUNCTION muse_auth.save_local_image(subject_id uuid, owner_id uuid, post_key uuid, ver integer,
  pos integer, large_image bytea, small_image bytea)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE media_key uuid;
BEGIN
  PERFORM FROM muse_auth.users WHERE id=owner_id AND status='active' FOR SHARE;
  IF NOT FOUND THEN RETURN false; END IF;
  PERFORM FROM muse_content.posts p JOIN muse_content.post_versions v ON (v.post_id,v.version)=(p.id,p.current_version)
    WHERE p.id=post_key AND p.creator_id=owner_id AND p.status='draft' AND p.current_version=ver
      AND p.published_at IS NULL AND v.review='pending' FOR UPDATE OF p,v;
  IF NOT FOUND OR NOT muse_auth.owns_media_slot(subject_id,owner_id,post_key,ver,pos) THEN RETURN false; END IF;
  SELECT id INTO media_key FROM muse_content.media WHERE post_id=post_key AND version=ver AND position=pos;
  IF FOUND THEN
    RETURN EXISTS (SELECT FROM muse_content.local_images img JOIN muse_content.media m ON m.id=img.media_id
      WHERE m.id=media_key AND m.scan_state='cleared' AND img.preview=large_image AND img.thumbnail=small_image);
  END IF;
  INSERT INTO muse_content.media(post_id,version,position,scan_state) VALUES(post_key,ver,pos,'cleared') RETURNING id INTO media_key;
  INSERT INTO muse_content.local_images VALUES(media_key,large_image,small_image);
  RETURN true;
END $$;
CREATE FUNCTION muse_auth.read_local_image(subject_id uuid, owner_id uuid, post_key uuid, ver integer, pos integer, variant text)
RETURNS bytea LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT CASE variant WHEN 'preview' THEN img.preview WHEN 'thumbnail' THEN img.thumbnail END
    FROM muse_content.media m JOIN muse_content.local_images img ON img.media_id=m.id
    WHERE muse_auth.owns_media_slot(subject_id,owner_id,post_key,ver,pos)
      AND m.post_id=post_key AND m.version=ver AND m.position=pos AND m.scan_state='cleared'
$$;
REVOKE ALL ON TABLE muse_content.local_images FROM PUBLIC;
REVOKE ALL ON FUNCTION muse_auth.owns_media_slot(uuid,uuid,uuid,integer,integer),
  muse_auth.save_local_image(uuid,uuid,uuid,integer,integer,bytea,bytea),
  muse_auth.read_local_image(uuid,uuid,uuid,integer,integer,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION muse_auth.owns_media_slot(uuid,uuid,uuid,integer,integer),
  muse_auth.save_local_image(uuid,uuid,uuid,integer,integer,bytea,bytea),
  muse_auth.read_local_image(uuid,uuid,uuid,integer,integer,text) TO muse_auth_runtime;
