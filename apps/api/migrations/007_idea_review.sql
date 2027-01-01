ALTER INDEX muse_content.idea_review_queue RENAME TO idea_review_queue_idx;

-- Local database operators review the exact version the creator submitted.
CREATE VIEW muse_content.idea_review_queue AS
SELECT p.id, v.version, v.title, v.description, v.credit, v.rights, w.submitted_at
FROM muse_content.idea_work w
JOIN muse_content.posts p ON p.id=w.post_id
JOIN muse_content.post_versions v ON (v.post_id,v.version)=(p.id,p.current_version)
WHERE w.submitted_at IS NOT NULL AND p.status='draft' AND v.review='pending';

CREATE TABLE muse_content.idea_review_events (
  post_id uuid NOT NULL, version integer NOT NULL,
  decision text NOT NULL CHECK (decision IN ('approve','reject','remove')),
  reviewer name NOT NULL DEFAULT session_user,
  decided_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(post_id,version,decision),
  FOREIGN KEY(post_id,version) REFERENCES muse_content.post_versions ON DELETE CASCADE
);

CREATE FUNCTION muse_content.decide_idea(pid uuid, ver integer, action text)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,pg_temp AS $$
DECLARE post_status text; review_state text;
BEGIN
  SELECT p.status,v.review INTO post_status,review_state
  FROM muse_content.posts p
  JOIN muse_content.post_versions v ON (v.post_id,v.version)=(p.id,p.current_version)
  JOIN muse_content.idea_work w ON w.post_id=p.id
  WHERE p.id=pid AND v.version=ver AND w.submitted_at IS NOT NULL
  FOR UPDATE OF p,v;
  IF NOT FOUND THEN RAISE EXCEPTION 'Submitted version required'; END IF;
  IF action='remove' AND post_status='published' THEN
    UPDATE muse_content.posts SET status='removed',visibility='private' WHERE id=pid;
  ELSIF action IN ('approve','reject') AND post_status='draft' AND review_state='pending' THEN
    IF action='approve' THEN
      IF NOT EXISTS (SELECT FROM muse_content.posts p JOIN muse_auth.users u ON u.id=p.creator_id
        JOIN muse_content.post_versions v ON (v.post_id,v.version)=(p.id,p.current_version)
        JOIN muse_content.media m ON (m.post_id,m.version)=(v.post_id,v.version)
        JOIN muse_content.local_images i ON i.media_id=m.id
        WHERE p.id=pid AND u.status='active' AND v.rights='original' AND v.credit ~ '[^[:space:]]'
          AND m.position=0 AND m.scan_state='cleared')
        OR EXISTS (SELECT FROM muse_content.media WHERE post_id=pid AND version=ver AND scan_state<>'cleared')
        THEN RAISE EXCEPTION 'Credit, rights and cleared image required'; END IF;
      UPDATE muse_content.post_versions SET review='approved' WHERE post_id=pid AND version=ver;
      UPDATE muse_content.posts SET status='published',visibility='public' WHERE id=pid;
    ELSE
      UPDATE muse_content.post_versions SET review='rejected' WHERE post_id=pid AND version=ver;
    END IF;
  ELSE
    RAISE EXCEPTION 'Decision conflicts with current state';
  END IF;
  INSERT INTO muse_content.idea_review_events(post_id,version,decision) VALUES(pid,ver,action);
END $$;
REVOKE ALL ON muse_content.idea_review_events,muse_content.idea_review_queue FROM PUBLIC;
REVOKE ALL ON FUNCTION muse_content.decide_idea(uuid,integer,text) FROM PUBLIC;
