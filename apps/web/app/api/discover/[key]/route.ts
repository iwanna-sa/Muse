import { discoverQuery, parseDiscoverSearch, isLocalAccountMode, readConfig } from '@muse/contracts';

export async function GET(req: Request, context: {params: Promise<{key:string}>}) {
  const {key} = await context.params;
  const headers = {'Cache-Control':'no-store'};
  if (!isLocalAccountMode(process.env) || process.env.MUSE_MEDIA_MODE !== 'local-images' ||
    !(key === 'latest' || /^(?:thumb-)?[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(key)))
    return Response.json({error:'not_found'},{status:404,headers});
  const params=new URL(req.url).searchParams;
  const query=parseDiscoverSearch(params);
  if (!query || (key!=='latest' && params.size)) return Response.json({error:'invalid_input'},{status:400,headers});
  try {
    const upstream = await fetch(`${readConfig(process.env).origin}/v1/discover/${key}${discoverQuery(query.q,query.platform)}`,{
      cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000),
    });
    return new Response(upstream.body,{status:upstream.status,headers:{...headers,'Content-Type':upstream.ok && key.startsWith('thumb-') ? 'image/webp' : 'application/json'}});
  } catch {return Response.json({error:'unavailable'},{status:503,headers});}
}
