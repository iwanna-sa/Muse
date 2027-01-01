import {Image,Pressable,View} from 'react-native';
import {publishedCopy,usePublished} from '@muse/design/published';
import {Button,Label,useDisplay} from './Components';

export function Published({origin,id,go}:{origin:string;id:string;go:(path:string)=>void}) {
  const {locale}=useDisplay();
  const t=publishedCopy[locale];
  const {state,retry}=usePublished(`${origin}/v1/discover/${encodeURIComponent(id)}`);
  return <View style={{gap:12}}>
    {id!=='latest' && <Button onPress={()=>go('/')}>{t.back}</Button>}
    {state.status==='list' ? <><Label variant="Section">{t.heading}</Label>
      {state.items.length ? state.items.map(item=><Pressable key={item.id} accessibilityRole="link" accessibilityLabel={item.title} onPress={()=>go(`/published/${item.id}`)} style={{gap:4}}>
        <Image source={{uri:`${origin}/v1/discover/thumb-${item.id}`}} style={{width:'100%',height:160,borderRadius:12}}/>
        <Label>{item.title}</Label><Label variant="Caption">{item.credit}</Label></Pressable>) : <Label>{t.empty}</Label>}</>
    : state.status==='detail' ? <><Label variant="Title">{state.idea.title}</Label>
      <Image accessibilityLabel={state.idea.title} resizeMode="contain" source={{uri:`data:image/webp;base64,${state.idea.image}`}} style={{width:'100%',height:240}}/>
      <Label>{state.idea.description}</Label><Label>{t.rights} · {state.idea.credit}</Label></>
    : <><Label>{t[state.status]}</Label>{state.status==='failed' && <Button onPress={retry}>{t.retry}</Button>}</>}
  </View>;
}
