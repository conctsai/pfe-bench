import RAPIER from '../../core/vendor/rapier.mjs';
import {common,keys,number} from '../shared/validate.js';
import {random,clamp} from '../optics/physics.js';
import {detectorPower,readMeter} from './physics.js';
export const RAIL={length:1200,width:100,height:20,carrier:[90,82,16],minX:50,maxX:1150};
export const SCAN_PITCH=.5,WIDTH_PITCH=.01;
let initialized;
export async function createDiffractionWorld(config){
 const seed=common(config,'diffraction'),rng=random(seed),instrument=keys(config.instrument??{},['detector','laser'],'instrument'),initial=keys(config.initial??{},['width','background','sourcePower','waist','scan','positions'],'initial');
 const detector=instrument.detector??'digital',laser=instrument.laser??'red';if(!['digital','analog'].includes(detector)||!['red','green'].includes(laser))throw Error('Invalid instrument');
 const devices={source:{id:'source',x:100,y:0,z:130,angle:0,lock:0},slit:{id:'slit',x:320,y:(rng()-.5)*3,z:126+rng()*8,angle:15+rng()*18,lock:0},detector:{id:'detector',x:1060,y:(rng()-.5)*6,z:126+rng()*8,angle:0,lock:0}};
 for(const [id,o]of Object.entries(keys(initial.positions??{},['source','slit','detector'],'positions'))){keys(o,['x','y','z','angle','lock'],'position');if(id!=='slit'&&o.angle)throw Error('Only the slit has a rotary mount');for(const[k,v]of Object.entries(o))devices[id][k]=number(v,...({x:[50,1150],y:[-8,8],z:[110,165],angle:[-180,180],lock:[0,1]}[k]),id+'.'+k);}
 if(devices.slit.x-devices.source.x<90.01||devices.detector.x-devices.slit.x<90.01)throw Error('Initial carriers intersect or are out of order');
 const targetWidth=number(initial.width??(.07+rng()*.11),.04,.25,'width'),s={task:'diffraction',seed,instrument:{detector,laser},devices,targetWidth,width:targetWidth,slitHeight:8,wavelengthNm:laser==='red'?632.8:532,sourcePower:number(initial.sourcePower??(800+rng()*400),400,2000,'sourcePower'),waist:number(initial.waist??2.5,2,4,'waist'),background:number(initial.background??(.003+rng()*.004),0,.009,'background'),detectorWidth:.2,detectorHeight:2,scan:number(initial.scan??(rng()-.5)*8,-40,40,'scan'),range:3,power:true,meter:0,time:0,held:null,phase:'active',action_index:0,clicks:[],evidence:[],result:null,maxPenetration:0};
 initialized??=RAPIER.init();await initialized;const w=new RAPIER.World({x:0,y:0,z:0}),carriers={},blades=[],probe=[],stops=[];
 function box(size){const b=w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());return {b,c:w.createCollider(RAPIER.ColliderDesc.cuboid(...size.map(x=>x/2)),b)};}
 for(const id of Object.keys(devices))carriers[id]=box(RAIL.carrier);
 for(const sign of [-1,1])blades.push({...box([.4,16,12]),sign});
 probe.push({...box([12,8,12]),base:[6,0,0]},{...box([6,4,14]),base:[6,0,-13]});
 for(const sign of [-1,1])stops.push({...box([16,4,20]),base:[6,sign*46,-4]});
 const screen=box([2,110,70]),base=box([40,108,8]),detectorSupport=box([12,12,4]),slitSupport=box([12,12,13]),slitPlate=box([22,24,5]);
 function sync(){
  for(const d of Object.values(devices))carriers[d.id].b.setTranslation({x:d.x,y:0,z:34},false);
  const d=devices.slit,a=d.angle*Math.PI/180,c=Math.cos(a),sn=Math.sin(a);
  for(const o of blades){const y=o.sign*(8+s.width/2);o.b.setTranslation({x:d.x,y:d.y+y*c,z:d.z+y*sn},false);o.b.setRotation({x:Math.sin(a/2),y:0,z:0,w:Math.cos(a/2)},false);}
  const t=devices.detector;for(const o of [...probe,...stops])o.b.setTranslation({x:t.x+o.base[0],y:t.y+o.base[1]+(probe.includes(o)?s.scan:0),z:t.z+o.base[2]},false);
  screen.b.setTranslation({x:t.x+24,y:t.y,z:t.z},false);base.b.setTranslation({x:t.x+6,y:t.y,z:t.z-24},false);detectorSupport.b.setTranslation({x:t.x,y:t.y,z:t.z-30},false);slitSupport.b.setTranslation({x:d.x,y:d.y,z:d.z-44.5},false);slitPlate.b.setTranslation({x:d.x,y:d.y,z:d.z-53.5},false);w.propagateModifiedBodyPositionsToColliders();
 }
 function audit(){let penetration=0;const parts=Object.values(carriers);for(let i=0;i<parts.length;i++)for(let j=i+1;j<parts.length;j++){const c=parts[i].c.contactCollider(parts[j].c,0);if(c)penetration=Math.max(penetration,-c.distance);}const bc=blades[0].c.contactCollider(blades[1].c,0);if(bc)penetration=Math.max(penetration,-bc.distance);for(const a of probe)for(const b of [...stops,screen,base,detectorSupport]){const c=a.c.contactCollider(b.c,0);if(c)penetration=Math.max(penetration,-c.distance);}for(const a of blades)for(const b of [slitSupport,slitPlate]){const c=a.c.contactCollider(b.c,0);if(c)penetration=Math.max(penetration,-c.distance);}s.maxPenetration=Math.max(s.maxPenetration,penetration);return {max_penetration:penetration,max_recorded_penetration:s.maxPenetration,post_bore_clearance:.1,lead_nut_clearance:.15,rotor_bore_clearance:.3};}
 function slide(id,dx){const d=devices[id];if(!d||d.lock>=.8)return;dx=clamp(d.x+dx,RAIL.minX,RAIL.maxX)-d.x;if(!dx)return;let fraction=1;for(const [other,o]of Object.entries(carriers))if(other!==id){const hit=carriers[id].c.castCollider({x:dx,y:0,z:0},o.c,{x:0,y:0,z:0},.01,1,false);if(hit&&hit.time_of_impact>=0)fraction=Math.min(fraction,hit.time_of_impact);}d.x+=dx*fraction;sync();audit();}
 function scan(delta){const dy=clamp(s.scan+delta,-40,40)-s.scan;if(!dy)return;let fraction=1;for(const a of probe)for(const b of stops){const hit=a.c.castCollider({x:0,y:dy,z:0},b.c,{x:0,y:0,z:0},.001,1,false);if(hit&&hit.time_of_impact>=0)fraction=Math.min(fraction,hit.time_of_impact);}s.scan+=dy*fraction;sync();audit();}
 function aperture(delta){const target=clamp(s.width+delta,0,.35);delta=target-s.width;let fraction=1;if(delta<0){const a=devices.slit.angle*Math.PI/180,hit=blades[0].c.castCollider({x:0,y:-delta*Math.cos(a),z:-delta*Math.sin(a)},blades[1].c,{x:0,y:0,z:0},0,1,false);if(hit&&hit.time_of_impact>=0)fraction=Math.min(fraction,hit.time_of_impact);}s.width=Math.max(0,s.width+delta*fraction);
  // Parallel planar blade faces have exact contact at the joint's zero. Refine
  // the sub-micron f32 shape-cast residual, not a measurement answer or display.
  if(target===0)s.width=0;sync();audit();}
 function turn(id,turns){if(s.held)return;const [name,control]=id?.split(':')??[];if(id==='detector:scan'){scan(turns*SCAN_PITCH);return;}if(id==='slit:width'){aperture(-turns*WIDTH_PITCH);return;}if(id==='meter:range'){s.range=clamp(Math.round(s.range+turns*6),0,3);return;}const d=devices[name];if(!d)return;
  if(control==='height')d.z=clamp(d.z+turns*2,110,165);else if(control==='lateral')d.y=clamp(d.y+turns,-8,8);else if(control==='angle'&&name==='slit')d.angle=((d.angle+turns*360+540)%360)-180;else if(control==='lock')d.lock=clamp(d.lock+turns,0,1);else if(control==='fine')slide(name,turns*2);sync();audit();
 }
 function pick(id){if(id==='probe'||devices[id])s.held=id;}
 function move(d){if(s.held==='probe')scan(d[1]);else if(s.held)slide(s.held,d[0]);}
 function advance(dt){const target=detectorPower(s);s.meter=target+(s.meter-target)*Math.exp(-dt/.12);s.time+=dt;sample();}
 function sample(){s.evidence.push({step:s.action_index,time:s.time,scan:s.scan,reading:readMeter(s),width:s.width});if(s.evidence.length>2500)s.evidence.splice(0,500);}
 function answer(a){const error=Math.abs(a.a-s.targetWidth)/s.targetWidth,ok=Number.isFinite(a.a)&&error<=.03;s.result={score:ok?1:0,submitted:a,relativeError:error};s.phase=ok?'success':'failure';}
 sync();audit();if(s.maxPenetration>.002){w.free();throw Error('Initial geometry intersects');}s.meter=detectorPower(s);
 return {state:s,slide,scan,turn,pick,move,release(){s.held=null;},rotate(){},press(id){if(id==='source:power')s.power=!s.power;},advance,sample,answer,audit,destroy(){w.free();}};
}
