import {Image,View} from 'react-native';
import {publishedCopy,usePublished} from '@muse/design/published';
import {Button,Label,useDisplay} from './Components';

export function Published({origin,id,go}:{origin:string;id:string;go:(path:string)=>void}) {
  const {locale}=useDisplay();
  const t=publishedCopy[locale];
  const {state,retry}=usePublished(`${origin}/v1/discover/${encodeURIComponent(id)}`);
  return <View style={{gap:12}}>
    {id!=='latest' && <Button onPress={()=>go('/')}>{t.back}</Button>}
    {state.status==='list' ? <><Label variant="Section">{t.heading}</Label>
      {state.items.length ? state.items.map(item=><Button key={item.id} onPress={()=>go(`/published/${item.id}`)}>{item.title} · {item.credit}</Button>) : <Label>{t.empty}</Label>}</>
    : state.status==='detail' ? <><Label variant="Title">{state.idea.title}</Label>
      <Image accessibilityLabel={state.idea.title} resizeMode="contain" source={{uri:`data:image/webp;base64,${state.idea.image}`}} style={{width:'100%',height:240}}/>
      <Label>{state.idea.description}</Label><Label>{t.rights} · {state.idea.credit}</Label></>
    : <><Label>{t[state.status]}</Label>{state.status==='failed' && <Button onPress={retry}>{t.retry}</Button>}</>}
  </View>;
}
