'use client';
import {publishedCopy,usePublished} from '@muse/design/published';

export function Published({id,locale}:{id:string;locale:'th'|'en'}) {
  const t=publishedCopy[locale];
  const {state,retry}=usePublished('/api/discover/'+encodeURIComponent(id));
  return <section className="notice">
    {id!=='latest' && <a href="/">{t.back}</a>}
    {state.status==='list' ? <><h2>{t.heading}</h2>{state.items.length
      ? <ul className="published-grid">{state.items.map(item=><li key={item.id}><a href={`/published/${item.id}`}><img loading="lazy" alt="" src={`/api/discover/thumb-${item.id}`}/><strong>{item.title}</strong></a><small>{item.credit}</small></li>)}</ul>
      : <p>{t.empty}</p>}</> : state.status==='detail' ? <>
      <h2>{state.idea.title}</h2><img src={`data:image/webp;base64,${state.idea.image}`} alt={state.idea.title} style={{maxWidth:'100%'}}/>
      <p>{state.idea.description}</p><p>{t.rights} · {state.idea.credit}</p>
    </> : <p aria-live="polite">{t[state.status]} {state.status==='failed' && <button type="button" onClick={retry}>{t.retry}</button>}</p>}
  </section>;
}
