-- Both projections start from the CP5.1 eligibility view and require a cleared local image.
CREATE VIEW muse_content.public_ideas AS
SELECT c.id,c.version,c.title,c.published_at,v.credit,v.description,i.thumbnail
FROM muse_content.discover_cards c
JOIN muse_content.post_versions v ON (v.post_id,v.version)=(c.id,c.version)
JOIN muse_content.media m ON (m.post_id,m.version)=(c.id,c.version) AND m.position=0 AND m.scan_state='cleared'
JOIN muse_content.local_images i ON i.media_id=m.id
WHERE c.kind='idea' AND v.rights='original';
CREATE FUNCTION muse_auth.published_idea(key uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
SELECT CASE WHEN key IS NULL THEN
 (SELECT jsonb_build_object('items',coalesce(jsonb_agg(to_jsonb(card) ORDER BY card.published_at DESC,card.id DESC),'[]'::jsonb))
 FROM (SELECT id,title,credit,published_at FROM muse_content.public_ideas ORDER BY published_at DESC,id DESC LIMIT 24) card)
 ELSE (SELECT jsonb_build_object('id',id,'title',title,'description',description,'credit',credit,
 'image',replace(encode(thumbnail,'base64'),chr(10),'')) FROM muse_content.public_ideas WHERE id=key) END
$$;
REVOKE ALL ON FUNCTION muse_auth.published_idea(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION muse_auth.published_idea(uuid) TO muse_auth_runtime;
