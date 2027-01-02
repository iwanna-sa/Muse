'use client';
import {discoverQuery,discoverPlatforms,type DiscoverPlatform} from '@muse/contracts';
import {publishedCopy,usePublished} from '@muse/design/published';

export function Published({id,locale,term,platform,onFilter}:{term:string;platform:DiscoverPlatform;onFilter:(value:DiscoverPlatform)=>void;id:string;locale:'th'|'en'}) {
  const t=publishedCopy[locale];
  const suffix=id==='latest'?discoverQuery(term,platform):'';
  const labels=locale==='th'?{all:'ทั้งหมด',mobile:'มือถือ',web:'เว็บ'}:{all:'All platforms',mobile:'Mobile',web:'Web'};
  const noMatches=locale==='th'?'ไม่พบไอเดียที่ตรงกับการค้นหา':'No matching ideas.';
  const {state,retry}=usePublished('/api/discover/'+encodeURIComponent(id)+suffix);
  return <section className="notice">
    {id==='latest' && <div className="pills" role="group" aria-label={locale==='th'?'แพลตฟอร์ม':'Platform'}>
      {discoverPlatforms.map(value=><button type="button" key={value} aria-pressed={platform===value} onClick={()=>onFilter(value)}>{labels[value]}</button>)}
    </div>}
    {id!=='latest' && <a href="/">{t.back}</a>}
    {state.status==='list' ? <><h2>{t.heading}</h2>{state.items.length
      ? <ul className="published-grid">{state.items.map(item=><li key={item.id}><a href={`/published/${item.id}`}><img loading="lazy" alt="" src={`/api/discover/thumb-${item.id}`}/><strong>{item.title}</strong></a><small>{item.credit}</small></li>)}</ul>
      : <p>{suffix?noMatches:t.empty}</p>}</> : state.status==='detail' ? <>
      <h2>{state.idea.title}</h2><img src={`data:image/webp;base64,${state.idea.image}`} alt={state.idea.title} style={{maxWidth:'100%'}}/>
      <p>{state.idea.description}</p><p>{t.rights} · {state.idea.credit}</p>
    </> : <p aria-live="polite">{t[state.status]} {state.status==='failed' && <button type="button" onClick={retry}>{t.retry}</button>}</p>}
  </section>;
}
