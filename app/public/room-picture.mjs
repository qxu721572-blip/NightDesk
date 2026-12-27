import {openStill} from './stills.mjs';
import {basicLayers} from './framing.mjs';
import {installMotion} from './room-motion.mjs';

// Only the current operator can request the private backdrop and speech assets.
export async function mountRoom(info,auth,notify){
 async function media(shape){
   const {owner,operator}=auth();
   const res=await fetch('/api/roles/set-'+shape,{method:'POST',headers:{'x-desk-token':owner,'x-operator-proof':operator,'content-type':'application/json'},body:'{}'});
   if(!res.ok)throw Error(shape==='speech'?'未能读取本机口型。':'本机布景未能加载，请检查横竖版原件。');
   return res.blob()
 }
 const [png,mp4]=await Promise.all([media('wide'),media('tall')]);
 const wide=new File([png],info.name+'横版.png',{type:'image/png'});
 const file=new File([mp4],info.name+'竖版.mp4',{type:'video/mp4'});
 const entry=await openStill({kind:'scene-video',id:info.id,name:info.name,file},wide);
 const scene={...entry,pairedHost:info.actor};
 if(info.motion)installMotion(scene,info.motion,()=>media('speech'),notify);
 return scene
}
export function roomDefaults(layout,original=true){
 const wide=layout==='landscape',items=basicLayers();
 if(original)items[0].tone=wide?[95,104,96,0]:[96,102,94,0];
 Object.assign(items[1],wide?{x:.552,y:null,scale:1.02}:{x:.578,y:null,scale:1.64});
 items[1].tone=[102,108,103,12];
 return items
}
