import {common,keys,number} from '../shared/validate.js';
import {random,clamp} from '../optics/physics.js';
import {G,edgeDistance} from './geometry.js';
import {solveField,potentialAt,fieldAt,relaxMeter,meterIndication} from './physics.js';
import {D} from './differential-geometry.js';
import {createTwinMechanics} from './differential-contact.js';

export async function createDifferentialWorld(config){
 const seed=common(config,'field'),rng=random(seed);
 const instrument=keys(config.instrument??{},['design','electrodes','meter'],'instrument');
 if(instrument.design!=='differential-probe'||!['digital',undefined].includes(instrument.meter))throw Error('Invalid differential instrument');
 const kind=instrument.electrodes??'disks';if(!['disks','plates'].includes(kind))throw Error('Invalid electrodes');
 const initial=keys(config.initial??{},['voltage','sourceVoltage','zeroError','point','electrodes','stage','power','reverse','meterPower','shorted','inputScale','leadEmf'],'initial');
 const material=random(seed ^ 0x683dad71);
 // Differential transistor pair at finite tail current. Its input divider
 // maps thermal voltage to an equivalent terminal scale; the output resistor
 // yields scale*tanh(V/scale), with unity small-signal gain.
 const inputScale=number(initial.inputScale??(.28+.12*material()),.2,.6,'inputScale');
 const leadEmf=number(initial.leadEmf??(.035+.035*material()),0,.1,'leadEmf');
 const targetVoltage=number(initial.voltage??6+4*rng(),4,12,'voltage');
 const point=initial.point??[Math.round((rng()-.5)*4)*5,Math.round((rng()-.5)*4)*5];
 if(!Array.isArray(point)||point.length!==2)throw Error('Invalid point');point.forEach(v=>number(v,-45,45,'point'));
 const electrodes=initial.electrodes??[0,1].map(i=>({kind:kind==='disks'?'disk':'plate',x:(i?1:-1)*(100+rng()*15),y:(i?1:-1)*(25+rng()*20),...(kind==='disks'?{radius:15+rng()*8}:{width:12+rng()*6,height:65+rng()*20})}));
 if(!Array.isArray(electrodes)||electrodes.length!==2)throw Error('Invalid electrodes');
 for(const e of electrodes){
  keys(e,e.kind==='disk'?['kind','x','y','radius']:['kind','x','y','width','height'],'electrode');
  if(!['disk','plate'].includes(e.kind))throw Error('Invalid electrode kind');
  number(e.x,-135,135,'electrode.x');number(e.y,-65,65,'electrode.y');
  if(e.kind==='disk')number(e.radius,10,28,'electrode.radius');
  else {number(e.width,8,25,'electrode.width');number(e.height,45,100,'electrode.height');}
  if(edgeDistance(e,...point)<45)throw Error('P is too close to an electrode');
 }
 if(Math.hypot(electrodes[0].x-electrodes[1].x,electrodes[0].y-electrodes[1].y)<140)throw Error('Electrodes are too close');
 const stage={x:-38,y:-72,z:47,angle:25,...keys(initial.stage??{},['x','y','z','angle'],'stage')};
 for(const key of Object.keys(stage))number(stage[key],...D.limits[key],'stage.'+key);
 for(const k of ['power','reverse','meterPower','shorted'])if(initial[k]!==undefined&&typeof initial[k]!=='boolean')throw Error('Invalid '+k);
 const s={task:'field',seed,instrument:{design:'differential-probe',meter:'digital',electrodes:kind},
  targetVoltage,point:[...point],electrodes:structuredClone(electrodes),
  voltage:number(initial.sourceVoltage??clamp(targetVoltage+(rng()-.5)*1.2,0,12),0,12,'sourceVoltage'),
  zeroError:number(initial.zeroError??(rng()-.5)*.08,-.1,.1,'zeroError'),zeroAdjust:0,
  power:initial.power??true,reverse:initial.reverse??false,meterPower:initial.meterPower??true,shorted:initial.shorted??false,
  stage,command:{...stage},velocity:{x:0,y:0,z:0,angle:0},blocked:{x:false,y:false,z:false,angle:false},held:null,
  reading:0,needleVelocity:0,time:0,action_index:0,clicks:[],maxPenetration:0,phase:'active',result:null};
 const unit=solveField({electrodes,voltage:1}),localField=fieldAt(unit,...point);
 // The grading field is at P, NOT a finite-span reading and NOT a procedure.
 const truth={Ex:localField.Ex*targetVoltage,Ey:localField.Ey*targetVoltage};
 const mechanics=await createTwinMechanics(s);let revision=1;
 const excitation=()=>s.power?s.voltage*(s.reverse?-1:1):0;
 const potential=c=>c.kind==='electrode'?(c.electrode===0?excitation():0):potentialAt(unit,c.x,c.y)*excitation();
 function input(){
  const contacts=mechanics.contacts(),connected=contacts.every(Boolean);
  return {contacts,connected,voltage:connected?potential(contacts[1])-potential(contacts[0]):null};
 }
 function measurement(){
  const m=input(),indication=meterIndication(s,s.shorted||m.connected);
  return {...indication,contacts:structuredClone(m.contacts),contact:m.connected?{kind:'pair'}:null,
   shorted:s.shorted,spacing:D.spacing,
   axes:{x:Number(s.stage.x.toFixed(2)),y:Number(s.stage.y.toFixed(2)),z:Number(s.stage.z.toFixed(2)),angle:Number(s.stage.angle.toFixed(1))},
   sourceVoltage:Number(excitation().toFixed(3)),
   moving:Object.values(s.velocity).some(v=>Math.abs(v)>.02),blocked:structuredClone(s.blocked)};
 }
 function set(axis,value){s.command[axis]=clamp(value,...D.limits[axis]);}
 function turn(id,turns){
  number(turns,-20,20,'turns');
  const axis=id?.startsWith('stage:')?id.slice(6):null;
  if(axis in D.pitch)set(axis,s.command[axis]+turns*D.pitch[axis]);
  else if(id==='source:voltage'){s.voltage=clamp(s.voltage+16*turns,0,12);revision++;}
  else if(id==='meter:zero')s.zeroAdjust=clamp(s.zeroAdjust+.1*turns,-.2,.2);
 }
 function press(id){
  if(id==='source:power'){s.power=!s.power;revision++;}
  if(id==='source:reverse'){s.reverse=!s.reverse;revision++;}
  if(id==='meter:power')s.meterPower=!s.meterPower;
  if(id==='meter:short')s.shorted=!s.shorted;
 }
 function pick(id){if(id==='probe')s.held='probe';}
 function move(delta){if(s.held!=='probe')return;['x','y','z'].forEach((axis,i)=>set(axis,s.command[axis]+delta[i]));}
 function rotate(a){if(s.held==='probe')set('angle',s.command.angle+(a.yaw??0));} // pitch/roll restrained by the guides
 function release(){s.held=null;} // Self-locking stages hold position, rather than dropping a free probe.
 function advance(seconds){
  number(seconds,0,2,'seconds');
  for(let t=0;t<seconds-1e-12;){
   const dt=Math.min(1/120,seconds-t),w=D.naturalFrequency;
   for(const axis of ['x','y','z','angle']){
    // m q'' + 2 m w q' + m w²(q-command)=0, with motor force/speed limits.
    const acceleration=clamp(w*w*(s.command[axis]-s.stage[axis])-2*w*s.velocity[axis],-D.maxAcceleration[axis],D.maxAcceleration[axis]);
    s.velocity[axis]=clamp(s.velocity[axis]+acceleration*dt,-D.maxSpeed[axis],D.maxSpeed[axis]);
    const proposed=s.stage[axis]+s.velocity[axis]*dt,bounded=clamp(proposed,...D.limits[axis]);
    const delta=bounded-s.stage[axis],atStop=Math.abs(proposed-bounded)>1e-10;
    let reached=true;
    if(Math.abs(delta)>1e-10)reached=axis==='angle'?mechanics.turnAngle(delta):mechanics.translate(axis,delta)>.999999;
    s.blocked[axis]=atStop||!reached;if(s.blocked[axis])s.velocity[axis]=0;
   }
   const m=input(),angle=s.stage.angle*Math.PI/180;
   // Seebeck voltages arise in the output-side dissimilar-metal probe leads;
   // reversing electrical excitation leaves this thermal term unchanged.
   const emf=leadEmf*(Math.cos(angle)+.7*Math.sin(angle));
   const signal=m.connected?inputScale*Math.tanh(m.voltage/inputScale)+emf:0;
   const target=s.meterPower?(s.shorted?0:signal)+s.zeroError+s.zeroAdjust:0;
   relaxMeter(s,target,dt);t+=dt;
  }
 }
 function audit(){return {...mechanics.audit(),solver:{method:'Shortley-Weller SOR; two floating contacts; insulated sheet edges',spacing:unit.spacing,residual:unit.residual,iterations:unit.iterations,fieldRevision:revision}};}
 function answer(a){
  const error=Math.hypot(a.Ex-truth.Ex,a.Ey-truth.Ey),tolerance=.04*Math.max(10,Math.hypot(truth.Ex,truth.Ey));
  const ok=Number.isFinite(a.Ex)&&Number.isFinite(a.Ey)&&error<=tolerance;
  s.result={submitted:structuredClone(a),error,tolerance,score:ok?1:0};s.phase=ok?'success':'failure';
 }
 return {state:s,turn,press,pick,move,rotate,release,advance,answer,measurement,read:measurement,audit,
  display:()=>measurement().display,truth:()=>({...truth}),unitField:unit,destroy:()=>mechanics.destroy()};
}
