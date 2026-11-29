import RAPIER from '../../core/vendor/rapier.mjs';
import {common,integer,keys,number} from '../shared/validate.js';
import {random} from '../optics/physics.js';
import {RADIUS_MIN,RADIUS_MAX,GAUGE_MAX,GAUGE_PITCH,GAUGE_PROBE,GAUGE_PROBE_LENGTH,
 gaugeZ,MAX_ANGLE,WIRE_LO,STOP,guideSolids,shoeSolids,gateSolids,vaneSolid,swingStops,
 rotated,sideSign,probeCenter} from './geometry.js';
import {coefficients,evolve,newGate,gateReading,gaugeReading} from './physics.js';

const RAD=Math.PI/180,TOLERANCE=.03,SKIN=2e-8;
const zero={x:0,y:0,z:0};
const xAxis={x:0,y:0,z:-Math.SQRT1_2,w:Math.SQRT1_2};
const zAxis={x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2};
const vector=([x,y,z])=>({x:x/1000,y:y/1000,z:z/1000});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const quantize=(x,n)=>Number(x.toFixed(n));
let initialized;

function makeState(config){
 const seed=common(config,'torsion-wire'),rng=random(seed);
 const instr=keys(config.instrument??{},['gauge','timer'],'instrument');
 const gauge=instr.gauge??'digital',timer=instr.timer??'lcd';
 if(!['digital','dial'].includes(gauge)||!['lcd','drum'].includes(timer))throw Error('Invalid instrument');
 const init=keys(config.initial??{},['diameter','length','modulus','mass','deckInertia','radii','gap','angle','damping','braked','clamps'],'initial');
 const radii=init.radii??[Math.round(62+26*rng()),Math.round(65+26*rng())];
 if(!Array.isArray(radii)||radii.length!==2)throw Error('Invalid radii');
 const clamps=init.clamps??[1,1],braked=init.braked??true;
 if(!Array.isArray(clamps)||clamps.length!==2||typeof braked!=='boolean')throw Error('Invalid clamp or brake');
 return {
  task:'torsion-wire',seed,instrument:{gauge,timer},
  diameter:number(init.diameter??quantize(.86+.28*rng(),4),.85,1.16,'diameter'),
  length:integer(init.length??Math.round(445+174*rng()),440,630,'length'),
  modulus:number(init.modulus??quantize(26+60*rng(),3),26,86,'modulus'),
  mass:number(init.mass??quantize(.143+.051*rng(),3),.14,.20,'mass'),
  deckInertia:number(init.deckInertia??(.00048+.0002*rng()),.00045,.00070,'deckInertia'),
  damping:number(init.damping??(.000003+.000012*rng()),0,.000025,'damping'),
  gap:number(init.gap??quantize(2.85+.4*rng(),3),1.2,GAUGE_MAX,'gap'),
  radii:radii.map(v=>number(v,RADIUS_MIN,RADIUS_MAX,'radius')),
  clamps:clamps.map(v=>number(v,0,1,'clamp')),braked,
  theta:number(init.angle??0,-MAX_ANGLE/RAD,MAX_ANGLE/RAD,'angle')*RAD,omega:0,
  gate:newGate(),held:null,time:0,phase:'active',result:null,clicks:[],evidence:[],action_index:0,
  maxPenetration:0
 };
}

export async function createTorsionWorld(config){
 const s=makeState(config);
 initialized??=RAPIER.init();
 await initialized;
 const world=new RAPIER.World(zero);
 const box=f=>world.createCollider(RAPIER.ColliderDesc.cuboid(...f.size.map(x=>x/2000)).setTranslation(...f.pos.map(x=>x/1000)));
 function cylinder(radius,length,pos,rotation=zAxis){
  return world.createCollider(RAPIER.ColliderDesc.cylinder(length/2000,radius/1000).setRotation(rotation).setTranslation(...pos.map(x=>x/1000)));
 }
 // Only the wire section inside the axial gauge travel can meet a probe.
 const wire=cylinder(s.diameter/2,2*GAUGE_PROBE+.1,[0,0,gaugeZ(s)]);
 const probes=[-1,1].map(side=>cylinder(GAUGE_PROBE,GAUGE_PROBE_LENGTH,probeCenter(s.gap,side,gaugeZ(s)),xAxis));
 const stops=[0,1].map(i=>guideSolids(sideSign(i)).filter(f=>f.stop).map(box));
 const shoes=s.radii.map(radius=>shoeSolids().map(f=>box({...f,pos:[f.pos[0]+radius,f.pos[1],f.pos[2]]})));
 const pin=cylinder(STOP.pin,12,[-STOP.radius,0,STOP.z]);
 const pads=swingStops().map(box);
 // The timing instrument is a manual stopwatch; no optical counter is installed.
 function sync(){
  const q={x:0,y:0,z:Math.sin(s.theta/2),w:Math.cos(s.theta/2)};
  for(let i=0;i<2;i++){
   const sign=sideSign(i),parts=shoeSolids();
   shoes[i].forEach((c,j)=>{
    const [x,y,z]=parts[j].pos;
    c.setTranslation(vector(rotated([sign*s.radii[i]+x,y,z],s.theta)));c.setRotation(q);
   });
   guideSolids(sign).filter(f=>f.stop).forEach((f,j)=>{
    stops[i][j].setTranslation(vector(rotated(f.pos,s.theta)));stops[i][j].setRotation(q);
   });
  }
  pin.setTranslation(vector(rotated([-STOP.radius,0,STOP.z],s.theta)));
  probes.forEach((probe,i)=>probe.setTranslation(vector(probeCenter(s.gap,sideSign(i),gaugeZ(s)))));
 }
 function audit(){
  let max=0;
  const test=(a,b)=>{const hit=a.contactCollider(b,0);if(hit)max=Math.max(max,-hit.distance*1000);};
  for(let i=0;i<2;i++){
   test(probes[i],wire);
   for(const shoe of shoes[i])for(const stop of stops[i])test(shoe,stop);
  }
  test(probes[0],probes[1]);
  for(const c of pads)test(pin,c);
  s.maxPenetration=Math.max(max,s.maxPenetration);
  return {model:'constrained torsional oscillator, swept micrometer and slides, manual stopwatch',
   max_penetration:max,max_recorded_penetration:s.maxPenetration};
 }
 function pick(id){
  if(id==='rotor'){s.omega=0;s.held=id;}
  if((id==='mass:0'||id==='mass:1')&&s.braked)s.held=id;
 }
 function rotate(a){
  if(s.held!=='rotor'||s.braked||s.clamps.some(v=>v<.85))return;
  s.theta=clamp(s.theta+(a.roll??0)*RAD,-MAX_ANGLE,MAX_ANGLE);
  s.omega=0;sync();audit();
 }
 function move(delta){
  if(!s.braked||!s.held?.startsWith('mass:'))return;
  const i=Number(s.held.at(-1)),sign=sideSign(i);
  if(s.clamps[i]>.05)return;
  const axial=sign*(delta[0]*Math.cos(s.theta)+delta[1]*Math.sin(s.theta));
  // The keyed slide has one degree of freedom. The exact swept contact
  // coordinates are the inner stop faces offset by the shoe half-length.
  s.radii[i]=clamp(s.radii[i]+axial,RADIUS_MIN,RADIUS_MAX);
  sync();audit();
 }
 function turn(id,turns){
  if(id==='gauge'){
   const target=clamp(s.gap-GAUGE_PITCH*turns,0,GAUGE_MAX),d=target-s.gap;
   let fraction=1;
   if(d<0)for(let i=0;i<2;i++){
    // The two flat tips are centred on a circular wire. Their axial
    // centreline is the first point of contact on each tip. A ray gives
    // the exact cylinder intersection without a slender convex pair.
    const side=sideSign(i),travel=-d/2000;
    const ray=new RAPIER.Ray(vector([side*s.gap/2,0,gaugeZ(s)]),{x:-side,y:0,z:0});
    const contact=wire.castRay(ray,travel+SKIN,true);
    if(contact!==null)fraction=Math.min(fraction,Math.max(0,contact-SKIN)/travel);
   }
   s.gap+=d*fraction;sync();audit();
  }
  if(id?.startsWith('clamp:')&&s.braked){
   const i=Number(id.at(-1));
   s.clamps[i]=clamp(s.clamps[i]+turns,0,1);
  }
 }
 function press(id){
  if(id==='brake'){
   if(s.braked){if(s.clamps.every(v=>v>=.85)){s.braked=false;if(s.held?.startsWith('mass:'))s.held=null;}}
   else{s.braked=true;s.omega=0;}
  }
  if(id==='timer:start'){
   if(s.gate.armed){s.gate.last=s.time;s.gate.armed=false;}
   else {const elapsed=s.gate.first===null?0:s.gate.last-s.gate.first;s.gate.first=s.time-elapsed;s.gate.last=s.time;s.gate.armed=true;}
  }
  if(id==='timer:reset'){const armed=s.gate.armed;s.gate=newGate(armed);if(armed)s.gate.first=s.gate.last=s.time;}
 }
 function advance(seconds){
  if(s.braked||s.held==='rotor'){s.time+=seconds;return;}
  const coeff=coefficients(s);
  const next=evolve(coeff,{theta:s.theta,omega:s.omega},seconds);
  s.theta=next.theta;s.omega=next.omega;s.time+=seconds;sync();audit();
 }
 function answer(a){
  const relativeError=Math.abs(a.G/s.modulus-1),score=Number(relativeError<=TOLERANCE);
  s.phase=score?'success':'failed';s.result={score,relativeError,submitted:{G:a.G}};
 }
 sync();audit();
 return {state:s,pick,rotate,move,turn,press,advance,answer,release(){s.held=null;},
  audit,readings:()=>({gate:gateReading(s),gauge:gaugeReading(s)}),destroy(){world.free();}};
}
