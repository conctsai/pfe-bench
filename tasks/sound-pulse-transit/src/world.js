import {common,keys,number} from '../shared/validate.js';
import {random,clamp} from '../optics/physics.js';
import {FORMS,KNOBS,TRAVEL,geometryAudit} from './geometry.js';
import {TAU,sourcePhase,propagationGeometry,capture,traces,readTrace} from './physics.js';
export function createSoundWorld(config){
 const seed=common(config,'sound'),rng=random(seed),inst=keys(config.instrument??{},['kind'],'instrument'),kind=inst.kind??'mechanical';if(!FORMS[kind])throw Error('Invalid instrument kind');const i=keys(config.initial??{},['c','resonance','Q','reflection','attenuation','phaseOffset','position','backlash','zeroError','frequency','knobs','mode','on'],'initial'),spec=FORMS[kind];
 const s={task:'sound',seed,instrument:{kind},medium:{c:number(i.c??240+rng()*380,180,900,'c'),resonance:number(i.resonance??34500+rng()*3000,34000,38000,'resonance'),Q:number(i.Q??15,6,30,'Q'),reflection:number(i.reflection??.42,0,.55,'reflection'),attenuation:number(i.attenuation??.6,0,2,'attenuation'),phaseOffset:number(i.phaseOffset??rng()*TAU,-100,100,'phaseOffset')},position:number(i.position??20+rng()*20,0,TRAVEL,'position'),backlash:number(i.backlash??spec.backlash,0,.12,'backlash'),zeroError:number(i.zeroError??(rng()-.5)*.2,-.5,.5,'zeroError'),displayZero:0,screw:0,knobs:{frequency:number(i.frequency??32000+rng()*1000,25000,45000,'frequency'),lateral:(rng()-.5)*10,height:(rng()-.5)*6,yaw:(rng()-.5)*10,pitch:(rng()-.5)*8,gain:5,timebase:2},shafts:{frequency:0,fine:0},on:i.on??true,running:true,mode:i.mode??'TIME',time:0,phase:'active',action_index:0,clicks:[],result:null,evidence:[],sourceHistory:[],geometryHistory:[],capture:null};
 if(!['TIME','XY'].includes(s.mode)||typeof s.on!=='boolean')throw Error('Invalid initial mode or power');
 for(const [id,value]of Object.entries(keys(i.knobs??{},Object.keys(KNOBS).filter(k=>!['feed','fine'].includes(k)),'knobs'))){const k=KNOBS[id];s.knobs[id]=number(value,k.min,k.max,id);}s.screw=s.position;s.shafts.frequency=s.knobs.frequency/1000;s.sourceHistory.push({time:-1000,frequency:s.knobs.frequency,phase:-1000*TAU*s.knobs.frequency,on:s.on});const g=propagationGeometry(s);g.time=-1000;s.geometryHistory.push(g);s.capture=capture(s);
 const reading=()=>Number(((kind==='digital'?s.position:s.screw)+s.zeroError-s.displayZero).toFixed(kind==='digital'?3:2));
 function save(){s.evidence.push({step:s.action_index,time:s.time,position:reading(),frequency:Number(s.knobs.frequency.toFixed(0)),mode:s.mode,trace:readTrace(s)});if(s.evidence.length>1600)s.evidence.splice(0,300);}
 function sourceChange(){s.sourceHistory.push({time:s.time,phase:sourcePhase(s,s.time),frequency:s.knobs.frequency,on:s.on});}
 function geometryChange(){s.maxPenetration=Math.max(s.maxPenetration??0,geometryAudit(s).max_penetration);const g=propagationGeometry(s);if(s.geometryHistory.at(-1).time===s.time)s.geometryHistory.pop();s.geometryHistory.push(g);}
 function turn(id,turns){const k=KNOBS[id];if(!k)return;
  if(id==='feed'){s.screw=clamp(s.screw+turns*spec.pitch,-s.backlash/2,TRAVEL+s.backlash/2);if(s.screw>s.position+s.backlash/2)s.position=s.screw-s.backlash/2;if(s.screw<s.position-s.backlash/2)s.position=s.screw+s.backlash/2;s.position=clamp(s.position,0,TRAVEL);geometryChange();}
  else if(['frequency','fine'].includes(id)){const old=s.knobs.frequency;s.knobs.frequency=clamp(old+turns*k.rate,k.min,k.max);s.shafts[id]+=(s.knobs.frequency-old)/k.rate;sourceChange();}
  else{s.knobs[id]=clamp(s.knobs[id]+turns*k.rate,k.min,k.max);if(['lateral','height','yaw','pitch'].includes(id))geometryChange();}save();
 }
 function press(id){if(id==='mode')s.mode=s.mode==='TIME'?'XY':'TIME';else if(id==='power'){s.on=!s.on;sourceChange();}else if(id==='run'&&kind==='digital')s.running=!s.running;else if(id==='zero'&&kind==='digital')s.displayZero=s.position+s.zeroError;save();}
 function advance(dt){s.time+=dt;if(s.running&&dt>0)s.capture=capture(s);for(const key of ['sourceHistory','geometryHistory']){const i=s[key].findIndex(h=>h.time>=s.time-.1);if(i>1)s[key].splice(0,i-1);else if(i===-1&&s[key].length>1)s[key].splice(0,s[key].length-1);}save();}
 function answer(a){const error=Math.abs(a.c-s.medium.c)/s.medium.c,ok=Number.isFinite(a.c)&&error<=.01;s.result={submitted:a,error,score:ok?1:0};s.phase=ok?'success':'failure';}
 save();return {state:s,turn,press,advance,answer,reading,traces:()=>traces(s),readback:()=>readTrace(s),audit:()=>geometryAudit(s),destroy(){}};
}
