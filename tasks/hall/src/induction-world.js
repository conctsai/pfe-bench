import {common,keys,number,integer} from '../shared/validate.js';
import {random,clamp} from '../optics/physics.js';
import {PICKUP,CALIBRATION,SHUNT,DT,TRAVEL,V1_DIV,V2_DIV,TIME_DIV,
 makeFluxMap,dcTarget,circuitParameters,circuitStep,faraday,pickupGain} from './induction-physics.js';
import {clearances} from './induction-geometry.js';
import {makeAcquisition} from './induction-scope.js';

export function createInductionWorld(config) {
 const seed=common(config,'hall-gradient'),rng=random(seed);
 const instrument=keys(config.instrument??{},['design'],'instrument');
 if(instrument.design!=='induction-axial-scan')throw Error('Invalid induction design');
 const initial=keys(config.initial??{},['turns','upperTurns','amplitude','frequency','z','power','pickupReverse'],'initial');
 const lower=integer(initial.turns??Math.round(1050+350*rng()),800,1700,'turns');
 const upper=integer(initial.upperTurns??Math.round(lower*(.9+.2*rng())),Math.ceil(lower*84/100),Math.floor(lower*116/100),'upperTurns');
 const z=number(initial.z??145,TRAVEL.min,TRAVEL.max,'z');
 const s={task:'hall-gradient',seed,instrument:{design:instrument.design},phase:'active',result:null,
  action_index:0,clicks:[],time:0,z,zCommand:z,zVelocity:0,held:null,
  amplitude:number(initial.amplitude??55,0,120,'amplitude'),frequency:number(initial.frequency??55,10,150,'frequency'),
  power:initial.power??false,pickupReverse:initial.pickupReverse??false,
  ch1Position:2,ch2Position:4,timebasePosition:4,maxPenetration:0};
 for(const k of ['power','pickupReverse'])if(typeof s[k]!=='boolean')throw Error('Invalid '+k);
 const target=dcTarget(lower,upper),field=makeFluxMap(lower,upper),circuit=circuitParameters(lower,upper);
 const acquisition=makeAcquisition();let current=0,oscillatorPhase=0,revision=0,cached=null,cachedRevision=-1;
 const detent=k=>Math.round(s[k+'Position']);
 const div1=()=>V1_DIV[detent('ch1')],div2=()=>V2_DIV[detent('ch2')];
 function track() {
  const p=Math.max(0,...Object.values(clearances(s)).map(x=>-x));
  s.maxPenetration=Math.max(s.maxPenetration,p);return p;
 }
 function audit() {
  return {mode:'motorized coaxial prismatic guide; finite annular windings and pickup flux',
   max_penetration:track(),max_recorded_penetration:s.maxPenetration,
   clearances_mm:clearances(s),contact_gap:0,guide_radial_clearance:.2,
   time:s.time,position_mm:s.z,velocity_mm_s:s.zVelocity,
   integrator_dt:DT,scope_samples_per_second:1/DT,coil_time_constant:circuit.L/circuit.R};
 }
 function read() {
  if(cachedRevision===revision)return cached;
  const scope=acquisition.read(TIME_DIV[detent('timebase')]);
  cached={z:Math.round(s.z*100)/100,zCommand:Math.round(s.zCommand*100)/100,
   moving:Math.abs(s.zVelocity)>.001||Math.abs(s.z-s.zCommand)>.001,
   polarity:s.pickupReverse?-1:1,power:s.power,amplitude:s.amplitude,frequencySet:s.frequency,
   calibration:{...CALIBRATION},scope:{...scope,div1:div1(),div2:div2(),
    timeDiv:TIME_DIV[detent('timebase')],currentRMS:scope.vpp1===null?null:Math.round(scope.vpp1/(2*Math.SQRT2*SHUNT)*10000)/10000},time:s.time};
  cachedRevision=revision;return cached;
 }
 read.audit=audit;
 function turn(id,turns) {
  if(id==='height')s.zCommand=clamp(s.zCommand+turns*TRAVEL.pitch,TRAVEL.min,TRAVEL.max);
  else if(id==='amplitude')s.amplitude=clamp(s.amplitude+turns*10,0,120);
  else if(id==='frequency')s.frequency=clamp(s.frequency+turns*10,10,150);
  else if(['ch1','ch2','timebase'].includes(id)) {
   const scales={ch1:V1_DIV,ch2:V2_DIV,timebase:TIME_DIV},before=detent(id);
   s[id+'Position']=clamp(s[id+'Position']+turns*4,0,scales[id].length-1);
   if(detent(id)!==before)acquisition.clear();
  }
  revision++;track();
 }
 function press(id) {
  if(id==='power')s.power=!s.power;
  if(id==='pickupReverse')s.pickupReverse=!s.pickupReverse;
  revision++;
 }
 function pick(id){if(id==='carriage')s.held='carriage';}
 function move(d){if(s.held==='carriage'){s.zCommand=clamp(s.zCommand+d[2],TRAVEL.min,TRAVEL.max);revision++;}}
 function release(){s.held=null;}
 function mechanicalStep(dt) {
  const delta=s.zCommand-s.z;
  if(Math.abs(delta)<1e-9&&Math.abs(s.zVelocity)<1e-6){s.z=s.zCommand;s.zVelocity=0;return;}
  const vTarget=Math.sign(delta)*Math.min(TRAVEL.speed,Math.sqrt(2*TRAVEL.acceleration*Math.abs(delta)));
  const previous=s.zVelocity;
  s.zVelocity+=clamp(vTarget-s.zVelocity,-TRAVEL.acceleration*dt,TRAVEL.acceleration*dt);
  const next=s.z+(previous+s.zVelocity)*dt/2;
  if((s.zCommand-s.z)*(s.zCommand-next)<=0){s.z=s.zCommand;s.zVelocity=0;}
  else s.z=next;
  if(s.z<=TRAVEL.min){s.z=TRAVEL.min;s.zVelocity=Math.max(0,s.zVelocity);}
  if(s.z>=TRAVEL.max){s.z=TRAVEL.max;s.zVelocity=Math.min(0,s.zVelocity);}
 }
 function advance(seconds) {
  number(seconds,0,2,'seconds');
  for(let t=0;t<seconds-1e-12;) {
   const dt=Math.min(DT,seconds-t);mechanicalStep(dt);
   const e=circuitStep(current,oscillatorPhase,s.power?s.amplitude:0,s.frequency,circuit.R,circuit.L,dt);
   current=e.current;oscillatorPhase=e.phase;s.time+=dt;t+=dt;
   const emf=faraday(field(s.z+PICKUP.offset),current,e.derivative,s.zVelocity);
   // Twisted, shielded pickup leads; finite input loading is included. The
   // pickup L/(R+Rin) pole is <1 ns (phase error <5e-7 rad over this bandwidth).
   // Independent DC input offsets are retained in the DC-coupled scope samples.
   acquisition.append(s.time,SHUNT*current+.0012,
    (s.pickupReverse?-1:1)*pickupGain*emf+.000012,div1(),div2());
   s.maxPenetration=Math.max(s.maxPenetration,TRAVEL.min-s.z,s.z-TRAVEL.max,0);
  }
  revision++;track();
 }
 function answer(a) {
  const GError=Math.abs(a.G/target.G-1),zError=Math.abs(a.z0-target.z0);
  const ok=Number.isFinite(a.G)&&Number.isFinite(a.z0)&&GError<=.035&&zError<=.45;
  s.result={submitted:{...a},relative_errors:{G:GError},absolute_errors:{z0:zError},
   tolerances:{G:.035,z0:.45},score:Number(ok)};
  s.phase=ok?'success':'failure';
 }
 track();
 return {state:s,read,audit,turn,press,pick,move,release,rotate(){/* keyed nonrotating holder */},advance,answer,destroy(){}};
}
