import {Image,Pressable,View} from 'react-native';
import {discoverQuery,discoverPlatforms,type DiscoverPlatform} from '@muse/contracts';
import {publishedCopy,usePublished} from '@muse/design/published';
import {Button,Label,useDisplay} from './Components';

export function Published({origin,id,go,term,platform,onFilter}:{term:string;platform:DiscoverPlatform;onFilter:(value:DiscoverPlatform)=>void;origin:string;id:string;go:(path:string)=>void}) {
  const {locale,colors}=useDisplay();
  const t=publishedCopy[locale];
  const suffix=id==='latest'?discoverQuery(term,platform):'';
  const labels=locale==='th'?{all:'ทั้งหมด',mobile:'มือถือ',web:'เว็บ'}:{all:'All platforms',mobile:'Mobile',web:'Web'};
  const noMatches=locale==='th'?'ไม่พบไอเดียที่ตรงกับการค้นหา':'No matching ideas.';
  const {state,retry}=usePublished(`${origin}/v1/discover/${encodeURIComponent(id)}${suffix}`);
  return <View style={{gap:12}}>
    {id==='latest' && <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
      {discoverPlatforms.map(value=><Pressable accessibilityRole="button" key={value} accessibilityState={{selected:platform===value}}
        onPress={()=>onFilter(value)} style={{padding:12,borderRadius:12,backgroundColor:platform===value?colors.selected:colors.surface}}>
        <Label style={{color:platform===value?colors.onSelected:colors.text}}>{labels[value]}</Label></Pressable>)}
    </View>}
    {id!=='latest' && <Button onPress={()=>go('/')}>{t.back}</Button>}
    {state.status==='list' ? <><Label variant="Section">{t.heading}</Label>
      {state.items.length ? state.items.map(item=><Pressable key={item.id} accessibilityRole="link" accessibilityLabel={item.title} onPress={()=>go(`/published/${item.id}`)} style={{gap:4}}>
        <Image source={{uri:`${origin}/v1/discover/thumb-${item.id}`}} style={{width:'100%',height:160,borderRadius:12}}/>
        <Label>{item.title}</Label><Label variant="Caption">{item.credit}</Label></Pressable>) : <Label>{suffix?noMatches:t.empty}</Label>}</>
    : state.status==='detail' ? <><Label variant="Title">{state.idea.title}</Label>
      <Image accessibilityLabel={state.idea.title} resizeMode="contain" source={{uri:`data:image/webp;base64,${state.idea.image}`}} style={{width:'100%',height:240}}/>
      <Label>{state.idea.description}</Label><Label>{t.rights} · {state.idea.credit}</Label></>
    : <><Label>{t[state.status]}</Label>{state.status==='failed' && <Button onPress={retry}>{t.retry}</Button>}</>}
  </View>;
}
