import RAPIER from '../../core/vendor/rapier.mjs';
import {common,keys,number} from '../shared/validate.js';
import {random,clamp} from '../optics/physics.js';
import {FINE_PITCH,COARSE_PITCH,DOUBLET_CENTER_NM,DOUBLET_RANGE_NM,detectorSignal,positionReading,powerReading} from './physics.js';
import {CENTER_NM,WIDTH_RANGE_NM} from '../michelson-linewidth/coherence.js';
let initialized;
export const LIMITS={coarse:[-10,10],drive:[-.25,.25],tilt:[-.01,.01],screen:[160,260]};
export async function createMichelsonWorld(config){
 const doublet=config.task==='michelson-doublet',linewidth=config.task==='michelson-linewidth';
 const task=doublet||linewidth?config.task:'michelson';
 const seed=common(config,task),rng=random(seed),ins=keys(config.instrument??{},linewidth?['readout','profile']:['readout'],'instrument');
 const spectralField=doublet?'separation':linewidth?'linewidth':'wavelength';
 const init=keys(config.initial??{},[spectralField,'backlash','drive','coarse','preload','waist','sourcePower','dark','screenDistance','tilts'],'initial');
 const readout=ins.readout??'mechanical';if(!['mechanical','digital'].includes(readout))throw Error('Invalid readout');
 const drive=number(init.drive??(.03+rng()*.04),-.25,.25,'drive'),backlash=number(init.backlash??(.008+rng()*.004),0,.02,'backlash'),preload=number(init.preload??(rng()-.5),-.5,.5,'preload');
 const arms={moving:{tiltU:(rng()-.5)*.001,tiltV:(rng()-.5)*.001,open:true},fixed:{tiltU:(rng()-.5)*.001,tiltV:(rng()-.5)*.001,open:true}};
 for(const [id,values] of Object.entries(keys(init.tilts??{},['moving','fixed'],'tilts'))){keys(values,['u','v'],'tilt');for(const [axis,value]of Object.entries(values))arms[id][axis==='u'?'tiltU':'tiltV']=number(value,-.01,.01,'tilt');}
 const wavelengthNm=doublet?DOUBLET_CENTER_NM:linewidth?CENTER_NM:number(init.wavelength??(550+rng()*150),480,750,'wavelength');
 const s={task,seed,instrument:{readout},wavelengthNm,backlash,drive,q:drive-backlash*preload,coarse:number(init.coarse??0,-10,10,'coarse'),waist:number(init.waist??.01,.008,.016,'waist'),sourcePower:number(init.sourcePower??1000,500,2000,'sourcePower'),dark:number(init.dark??(.002+rng()*.003),0,.02,'dark'),screenDistance:number(init.screenDistance??180,160,260,'screenDistance'),arms,power:true,zero:0,meter:0,time:0,held:null,phase:'active',action_index:0,clicks:[],evidence:[],result:null,maxPenetration:0};
 if(doublet){
  const [min,max]=DOUBLET_RANGE_NM;
  s.separationNm=number(init.separation??(min+(max-min)*rng()),min,max,'separation');
 }
 if(linewidth){
  const profile=ins.profile??'gaussian',[min,max]=WIDTH_RANGE_NM;
  if(!['gaussian','lorentzian'].includes(profile))throw Error('Invalid spectral profile');
  s.instrument.profile=profile;
  s.linewidthNm=number(init.linewidth??(min+(max-min)*rng()),min,max,'linewidth');
 }
 // The initial screw and carriage must both fit the finite translation bearing.
 if(s.q<-.25||s.q>.25)throw Error('Initial fine carriage is outside its travel');
 initialized??=RAPIER.init();await initialized;const w=new RAPIER.World({x:0,y:0,z:0}),parts=[];
 function box(size){const b=w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());const o={b,c:w.createCollider(RAPIER.ColliderDesc.cuboid(...size.map(x=>x/2)),b)};parts.push(o);return o;}
 const carriage=box([60,64,22]),stops=[-1,1].map(sign=>({...box([8,74,22]),sign})),fine=box([36,52,8]),fineStops=[-1,1].map(sign=>({...box([4,58,8]),sign}));
 const mirrors={moving:box([8,60,60]),fixed:box([8,60,60])},backplates={moving:box([6,70,70]),fixed:box([6,70,70])};
 const screen=box([80,12,14]),screenStops=[-1,1].map(sign=>({...box([90,8,14]),sign}));
 function quaternion(u,v,fixed){const a=(fixed?Math.PI/2:0)-u;const cy=Math.cos(v/2),sy=Math.sin(v/2),cz=Math.cos(a/2),sz=Math.sin(a/2);return {x:-sz*sy,y:cz*sy,z:sz*cy,w:cz*cy};}
 function sync(){carriage.b.setTranslation({x:740+s.coarse,y:0,z:105},false);for(const o of stops)o.b.setTranslation({x:740+o.sign*44,y:0,z:105},false);fine.b.setTranslation({x:740+s.coarse+s.q,y:0,z:129},false);for(const o of fineStops)o.b.setTranslation({x:740+s.coarse+o.sign*20.25,y:0,z:129},false);
  for(const id of ['moving','fixed']){const fixed=id==='fixed',m=s.arms[id];const angle=(fixed?Math.PI/2:0)-m.tiltU;mirrors[id].b.setTranslation({x:(fixed?600:740+s.coarse+s.q)+4.3*Math.cos(angle)*Math.cos(m.tiltV),y:(fixed?130:0)+4.3*Math.sin(angle)*Math.cos(m.tiltV),z:180-4.3*Math.sin(m.tiltV)},false);mirrors[id].b.setRotation(quaternion(m.tiltU,m.tiltV,fixed),false);backplates[id].b.setTranslation({x:fixed?600:740+s.coarse+s.q+21,y:fixed?151:0,z:180},false);backplates[id].b.setRotation(quaternion(0,0,fixed),false);}
  screen.b.setTranslation({x:600,y:-s.screenDistance,z:80},false);for(const o of screenStops)o.b.setTranslation({x:600,y:o.sign<0?-270:-150,z:80},false);w.propagateModifiedBodyPositionsToColliders();}
 function audit(){let penetration=0;const pairs=[...stops.map(o=>[carriage,o]),...fineStops.map(o=>[fine,o]),...screenStops.map(o=>[screen,o]),...['moving','fixed'].map(id=>[mirrors[id],backplates[id]])];for(const[a,b]of pairs){const c=a.c.contactCollider(b.c,0);if(c)penetration=Math.max(penetration,-c.distance);}s.maxPenetration=Math.max(s.maxPenetration,penetration);return {max_penetration:penetration,max_recorded_penetration:s.maxPenetration,rail_bore_clearance:.1,lead_bore_clearance:.15,model:'quasistatic constrained mounts and Gaussian Fresnel optics'};}
 function coarse(delta){let dx=clamp(s.coarse+delta,-10,10)-s.coarse,fraction=1;for(const o of stops){if(Math.sign(dx)===-o.sign)continue;const hit=carriage.c.castCollider({x:dx,y:0,z:0},o.c,{x:0,y:0,z:0},0,1,false);if(hit&&hit.time_of_impact>=0)fraction=Math.min(fraction,hit.time_of_impact);}s.coarse+=dx*fraction;sync();audit();}
 function screw(delta){s.drive=clamp(s.drive+delta,-.25,.25);const candidate=clamp(s.q,s.drive-s.backlash/2,s.drive+s.backlash/2),dx=clamp(candidate,-.25,.25)-s.q;let fraction=1;for(const o of fineStops){if(Math.sign(dx)===-o.sign)continue;const hit=fine.c.castCollider({x:dx,y:0,z:0},o.c,{x:0,y:0,z:0},0,1,false);if(hit&&hit.time_of_impact>=0)fraction=Math.min(fraction,hit.time_of_impact);}s.q+=dx*fraction;sync();audit();}
 function setScreen(delta){s.screenDistance=clamp(s.screenDistance+delta,160,260);sync();audit();}
 function turn(id,turns){if(s.held)return;if(id==='drive:fine')screw(turns*FINE_PITCH);else if(id==='drive:coarse')coarse(turns*COARSE_PITCH);else if(id==='screen:position')setScreen(turns*2);else{const[arm,axis]=id?.split(':')??[];if(arms[arm]&&['u','v'].includes(axis)){const key=axis==='u'?'tiltU':'tiltV';arms[arm][key]=clamp(arms[arm][key]+turns*.001,-.01,.01);sync();audit();}}}
 function pick(id){if(['moving','fixed','screen'].includes(id))s.held=id;}
 function move(d){if(s.held==='moving')coarse(d[0]);else if(s.held==='screen')setScreen(-d[1]);}
 function rotate(a){if(arms[s.held]){const m=arms[s.held];m.tiltU=clamp(m.tiltU+(a.yaw??0)*Math.PI/180,-.01,.01);m.tiltV=clamp(m.tiltV+(a.pitch??0)*Math.PI/180,-.01,.01);sync();audit();}}
 function press(id){if(id==='source:power')s.power=!s.power;else if(id==='drive:zero'&&readout==='digital')s.zero=s.coarse+s.q;else if(id?.endsWith(':shutter')&&arms[id.split(':')[0]])arms[id.split(':')[0]].open=!arms[id.split(':')[0]].open;}
 function sample(){s.evidence.push({step:s.action_index,time:s.time,position:positionReading(s),power:powerReading(s)});if(s.evidence.length>2500)s.evidence.splice(0,500);}
 function advance(dt){const target=detectorSignal(s);s.meter=target+(s.meter-target)*Math.exp(-dt/.04);s.time+=dt;sample();}
 function answer(a){
  const value=doublet?a.delta:linewidth?a.width:a.lambda,truth=doublet?s.separationNm:linewidth?s.linewidthNm:s.wavelengthNm;
  const tolerance=doublet?.03:linewidth?.04:.01;
  const error=Number.isFinite(value)?Math.abs(value-truth)/truth:null,ok=error!==null&&error<=tolerance;
  s.result={score:ok?1:0,submitted:a,relativeError:error};s.phase=ok?'success':'failure';
 }
 sync();audit();if(s.maxPenetration>.002){w.free();throw Error('Initial geometry intersects');}s.meter=detectorSignal(s);
 return {state:s,turn,pick,move,rotate,press,release(){s.held=null;},advance,coarse,screw,setScreen,answer,sample,audit,destroy(){w.free();}};
}
