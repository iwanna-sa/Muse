CREATE FUNCTION muse_auth.search_published_ideas(term text, platform text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
SELECT jsonb_build_object('items', coalesce(jsonb_agg(to_jsonb(card) ORDER BY published_at DESC,id DESC),'[]'::jsonb))
FROM (
  SELECT i.id,i.title,i.credit,i.published_at
  FROM muse_content.public_ideas i
  WHERE char_length(term)<=100 AND
    (term='' OR strpos(lower(i.title),lower(term))>0 OR strpos(lower(i.description),lower(term))>0
      OR strpos(lower(i.credit),lower(term))>0)
    AND (platform='all' OR (platform IN ('mobile','web') AND EXISTS (
      SELECT FROM muse_content.post_tags pt JOIN muse_content.tags t ON t.id=pt.tag_id
      WHERE pt.post_id=i.id AND pt.version=i.version AND t.label='platform:'||platform)))
  ORDER BY i.published_at DESC,i.id DESC LIMIT 24
) card
$$;
REVOKE ALL ON FUNCTION muse_auth.search_published_ideas(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION muse_auth.search_published_ideas(text,text) TO muse_auth_runtime;
