import RAPIER from '../../core/vendor/rapier.mjs';
import {common,keys,number,integer} from '../shared/validate.js';
import {random} from '../optics/physics.js';
import {AXIS,TRAVEL,LEAD,BEARING,RAILS,STOP_LENGTH,STOP_CENTRES} from './geometry.js';
import {windingPack,mutualBetween,primarySeries} from './windings.js';
import {driveAt,drivePhase} from './drive.js';
import {TIMES,VOLTS,KNOB_RATE,clamp,acquire,plotted} from './scope.js';

let initialized;
const TOLERANCE=.035;
const DISCHARGED=1e-8;

export async function createMutualWorld(config){
 const seed=common(config,'mutual-inductance'),rng=random(seed);
 const instrument=keys(config.instrument??{},['kind','coils'],'instrument');
 const kind=instrument.kind??'analog',coils=instrument.coils??'compact';
 if(!['analog','digital'].includes(kind)||!['compact','wide'].includes(coils))throw Error('Invalid instrument');
 const initial=keys(config.initial??{},['separation','frequency','amplitude','phase','power','output','windings'],'initial');
 const windingOverrides=keys(initial.windings??{},['primary','secondary'],'windings');
 const wide=coils==='wide';
 function pack(id){
  const values=keys(windingOverrides[id]??{},['radius','layers','turns'],id);
  return windingPack({
   radius:number(values.radius??((wide?32.8:30.8)+2*rng()),29,35,'radius'),
   layers:integer(values.layers??((wide?7:4)+Math.floor(2*rng())),3,8,'layers'),
   turns:integer(values.turns??(16+Math.floor(4*rng())),14,19,'turns')
  });
 }
 const primary=pack('primary'),secondary=pack('secondary');
 const shunt=wide?22:10,series=primarySeries(primary,shunt);
 const other=primarySeries(secondary,0);series.secondary={inductance:other.inductance,resistance:other.resistance-50};
 const s={
  task:'mutual-inductance',seed,instrument:{kind,coils},primary,secondary,shunt,series,
  loadPosition:0,burden:10,separation:number(initial.separation??(38+16*rng()),...TRAVEL,'separation'),
  frequency:number(initial.frequency??(1450+1000*rng()),1200,2800,'frequency'),
  amplitude:number(initial.amplitude??(4+4*rng()),3,8,'amplitude'),
  knobs:{time:0,ch1:7,ch2:5},
  power:initial.power??true,output:initial.output??false,running:true,
  time:0,segments:[],capture:null,phase:'active',result:null,action_index:0,clicks:[],evidence:[],maxPenetration:0
 };
 if(typeof s.power!=='boolean'||typeof s.output!=='boolean')throw Error('Invalid power/output');
 const endpoints=TRAVEL.map(x=>mutualBetween(primary,secondary,x));
 const M=()=>mutualBetween(primary,secondary,s.separation);
 function record(current,phase,mutual,secondaryInitial=0){
  const segment={start:s.time,initial:current,phase,frequency:s.frequency,amplitude:s.amplitude,output:s.output,mutual,burden:s.burden,secondaryInitial};
  if(s.segments.at(-1)?.start===s.time)s.segments[s.segments.length-1]=segment;
  else s.segments.push(segment);
  // The instrument's longest capture uses at most a few milliseconds of
  // pre-trigger history, plus 50 ms of displayed samples.
  while(s.segments.length>1&&s.segments[1].start<s.time-.1)s.segments.shift();
 }
 record(0,number(initial.phase??rng()*Math.PI*2,-1000,1000,'phase'),M());
 s.capture=acquire(s);

 initialized??=RAPIER.init();
 await initialized;
 const physics=new RAPIER.World({x:0,y:0,z:0});
 function rigid(x,length){
  const body=physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x,AXIS.y,BEARING.z));
  const collider=physics.createCollider(RAPIER.ColliderDesc.cuboid(length/2,BEARING.width/2,BEARING.height/2),body);
  return {body,collider};
 }
 const carriage=rigid(AXIS.x+s.separation,BEARING.length);
 const stops=STOP_CENTRES.map(x=>rigid(x,STOP_LENGTH));
 const flangeClearance=()=>s.separation-20.8;
 function audit(){
  let penetration=0;
  for(const stop of stops){
   const hit=carriage.collider.contactCollider(stop.collider,0);
   if(hit)penetration=Math.max(penetration,-hit.distance);
  }
  s.maxPenetration=Math.max(s.maxPenetration,penetration);
  return {max_penetration:penetration,max_recorded_penetration:s.maxPenetration,
   railClearanceMm:RAILS.clearance,coilAxialClearanceMm:flangeClearance(),
   model:'Coaxial windings, loaded secondary and bidirectional flux coupling, constrained axial carriage'};
 }
 const active=()=>s.segments.at(-1);
 function changeDrive(fn){
  const prior=active();
  const previous=driveAt(prior,s.time,s.series),current=previous.current;
  const phase=drivePhase(prior,s.time);
  fn();
  record(current,phase,prior.mutual,previous.secondary);
 }
 function move(delta){
  const prior=active();
  const previous=driveAt(prior,s.time,s.series),current=previous.current;
  if(s.output||Math.max(Math.abs(current),Math.abs(previous.secondary))>DISCHARGED)return;
  const desired=clamp(s.separation+delta,...TRAVEL)-s.separation;
  if(Math.abs(desired)<1e-10)return;
  const stop=stops[desired>0?1:0];
  const hit=carriage.collider.castCollider({x:desired,y:0,z:0},stop.collider,{x:0,y:0,z:0},0,1,false);
  const fraction=hit&&hit.time_of_impact>=0?hit.time_of_impact:1;
  s.separation+=desired*fraction;
  carriage.body.setTranslation({x:AXIS.x+s.separation,y:AXIS.y,z:BEARING.z},false);
  physics.propagateModifiedBodyPositionsToColliders();
  record(current,drivePhase(prior,s.time),M(),previous.secondary);
  audit();
 }
 function refresh(){
  if(s.running||kind==='analog')s.capture=acquire(s);
 }
 function turn(id,turns){
  if(id==='spacing')move(turns*LEAD);
  else if(id==='burden')changeDrive(()=>{s.loadPosition=clamp(s.loadPosition+turns*4,0,1);s.burden=[10,33][Math.round(s.loadPosition)];});
  else if(id==='frequency')changeDrive(()=>s.frequency=clamp(s.frequency+turns*250,1200,2800));
  else if(id==='amplitude')changeDrive(()=>s.amplitude=clamp(s.amplitude+turns*2,3,8));
  else if(Object.hasOwn(s.knobs,id)){
   const top=(id==='time'?TIMES:VOLTS).length-1;
   s.knobs[id]=clamp(s.knobs[id]+turns*KNOB_RATE,0,top);
  }else return;
  refresh();
 }
 function press(id){
  if(id==='power')s.power=!s.power;
  else if(id==='output')changeDrive(()=>s.output=!s.output);
  else if(id==='run'&&kind==='digital')s.running=!s.running;
  refresh();
 }
 function advance(dt){s.time+=dt;refresh();}
 function answer(a){
  const errors={A:Math.abs(a.A-endpoints[0]*1000)/(endpoints[0]*1000),B:Math.abs(a.B-endpoints[1]*1000)/(endpoints[1]*1000)};
  const ok=Number.isFinite(a.A)&&Number.isFinite(a.B)&&errors.A<=TOLERANCE&&errors.B<=TOLERANCE;
  s.result={score:ok?1:0,submitted:a,relativeErrors:errors};
  s.phase=ok?'success':'failure';
 }
 audit();
 return {state:s,turn,press,advance,answer,audit,plotted:()=>plotted(s),destroy:()=>physics.free()};
}
