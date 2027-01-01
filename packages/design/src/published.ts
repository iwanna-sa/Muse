import {useEffect,useState} from 'react';

export type PublishedCard = {id:string; title:string; credit:string};
type CatalogState = {status:'loading'|'missing'|'failed'} | {status:'list';items:PublishedCard[]} |
  {status:'detail';idea:PublishedCard & {description:string;image:string}};

export const publishedCopy = {
  en:{heading:'Latest published ideas',loading:'Loading ideas…',empty:'No ideas have been published yet.',
    missing:'This idea is no longer available.',failed:'Could not load published ideas.',retry:'Retry',back:'Back to Discover',rights:'Original work'},
  th:{heading:'ไอเดียที่เผยแพร่ล่าสุด',loading:'กำลังโหลดไอเดีย…',empty:'ยังไม่มีไอเดียที่เผยแพร่',
    missing:'ไอเดียนี้ไม่พร้อมให้ดูแล้ว',failed:'โหลดไอเดียไม่สำเร็จ',retry:'ลองอีกครั้ง',back:'กลับไป Discover',rights:'ผลงานต้นฉบับ'},
};

export function usePublished(endpoint:string) {
  const [state,setState]=useState<CatalogState>({status:'loading'});
  const [attempt,setAttempt]=useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: retry reruns the same endpoint.
  useEffect(()=>{
    const controller=new AbortController();
    let active=true;
    setState({status:'loading'});
    const timer=setTimeout(()=>controller.abort(),10000);
    async function read() {
      try {
        const response=await fetch(endpoint,{signal:controller.signal,credentials:'omit',cache:'no-store'});
        if (!active) return;
        if (!response.ok) {
          setState({status:response.status===404?'missing':'failed'});
          return;
        }
        const value=await response.json();
        if (active) setState(Array.isArray(value.items)?{status:'list',items:value.items}:{status:'detail',idea:value});
      } catch { if(active) setState({status:'failed'}); }
      finally {clearTimeout(timer);}
    }
    void read();
    return ()=>{active=false;clearTimeout(timer);controller.abort();};
  },[endpoint,attempt]);
  return {state,retry:()=>setAttempt(n=>n+1)};
}
