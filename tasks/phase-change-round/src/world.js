import RAPIER from '../../core/vendor/rapier.mjs';
import {NTC} from './thermometry.js';
import {common,keys,number} from '../shared/validate.js';
import {random,clamp} from '../optics/physics.js';
import {crucibleParts,fixtures,prismVertices,dielectricFaceGeometry,quaternion,REST,thermalContact,lidConductance} from './geometry.js';
import {integrate,PLATE_CAPACITY,jacketCapacity,baseCapacity,sampleLink,BOND_ALPHA,BASE_RESPONSE,JACKET_RESPONSE,reading,storedEnergy} from './physics.js';
import {BALANCE,MASS_REST,standardParts,panGeometry} from './mass-geometry.js';
import {STANDARD_MASS,CELL_TARE,comparatorMechanics,comparatorReading,turnComparator} from './mass-physics.js';

let initialized;
const zero={x:0,y:0,z:0},axes=['x','y','z'],angles=['pitch','yaw','roll'],skin=.003,maxDepth=.0015;
const v3=([x,y,z])=>({x,y,z});
export async function createPhaseWorld(config){
  const seed=common(config,'phase-change'),rng=random(seed);
  const instrument=keys(config.instrument??{},['crucible'],'instrument'),crucible=instrument.crucible??'round';
  if(!['round','hex'].includes(crucible))throw Error('Invalid crucible');
  const initial=keys(config.initial??{},['Tm','L','mass','solidCapacity','liquidCapacity','loss','ambient','voltage','pose'],'initial');
  const parameter=(name,lo,hi,fallback)=>number(initial[name]??fallback,lo,hi,name);
  const ambient=parameter('ambient',18,28,20+5*rng());
  const pose={x:REST.x,y:REST.y,z:REST.top+skin,pitch:0,yaw:0,roll:0,...keys(initial.pose??{},[...axes,...angles],'pose')};
  const limits={x:[-340,340],y:[-205,255],z:[0,340]};
  for(const [k,v]of Object.entries(pose))number(v,...(limits[k]??[-180,180]),'pose.'+k);
  const s={
    task:'phase-change',seed,instrument:{crucible},pose,ambient,
    Tm:parameter('Tm',39,56,40+14*rng()),
    L:parameter('L',90000,165000,95000+55000*rng()),
    mass:parameter('mass',.004,.006,(400+Math.floor(201*rng()))/100000),
    solidCapacity:parameter('solidCapacity',8,12,8+(crucible==='hex'?1:0)+2*rng()),
    liquidCapacity:parameter('liquidCapacity',8,16,10+4*rng()),
    loss:parameter('loss',.16,.38,.22+.12*rng()),
    voltage:parameter('voltage',0,14,0),power:false,cutout:false,
    enthalpy:0,plateTemperature:ambient,sensorTemperature:ambient,
    baseTemperature:ambient,jacketTemperature:ambient,jacketSensorTemperature:ambient,
    time:0,heatLoss:0,inputEnergy:0,excitationEnergy:0,excitation:250,meterZeroEnergy:0,meterZeroTime:0,
    held:null,maxPenetration:0,action_index:0,phase:'active',clicks:[],result:null,
    referenceEvidence:[],referenceFit:null,
    standardPose:{x:MASS_REST.x,y:MASS_REST.y,z:MASS_REST.top+skin,pitch:0,yaw:0,roll:0},
    balance:{coarse:0,fine:0,offset:0,contact:false},
  };
  initialized??=RAPIER.init();await initialized;
  const r=new RAPIER.World(zero);
  function descriptor(f){
    let d;
    if(f.type==='dielectricFace'){
      const g=dielectricFaceGeometry(f),vertices=new Float32Array(g.attributes.position.array);
      const indices=Uint32Array.from({length:vertices.length/3},(_,i)=>i);
      d=RAPIER.ColliderDesc.trimesh(vertices,indices);g.dispose();
    }
    else if(f.type==='box')d=RAPIER.ColliderDesc.cuboid(...f.size.map(x=>x/2));
    else if(f.type==='prism')d=RAPIER.ColliderDesc.convexHull(new Float32Array(prismVertices(f.r,f.length)));
    else {d=RAPIER.ColliderDesc.cylinder(f.length/2,f.r);if(f.axis!=='y')d.setRotation({x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2});}
    return d.setTranslation(...f.pos);
  }
  const fixed=fixtures().filter(f=>!f.internal).map(f=>({f,c:r.createCollider(descriptor(f))}));
  const solids=fixed.map(x=>x.c),pan=fixed.find(x=>x.f.id==='massPan').c;
  const movers=[];
  function add(id,p,parts,mass){
    const body=r.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    const o={id,p,body,parts:parts.filter(f=>!f.renderOnly).map(f=>r.createCollider(descriptor(f),body)),mass};movers.push(o);return o;
  }
  const cup=add('crucible',pose,crucibleParts(crucible),()=>s.mass+CELL_TARE[crucible]);
  const standard=add('standard',s.standardPose,standardParts(),()=>STANDARD_MASS);
  function sync(){
    for(const o of movers){o.body.setTranslation(v3(axes.map(k=>o.p[k])),false);o.body.setRotation(quaternion(o.p),false);}
    r.propagateModifiedBodyPositionsToColliders();
  }
  const obstacles=o=>[...solids,...movers.filter(p=>p!==o).flatMap(p=>p.parts)];
  function penetration(){
    let depth=0;
    for(const o of movers)for(const c of o.parts)for(const obstacle of obstacles(o)){
      const hit=c.contactCollider(obstacle,0);if(hit)depth=Math.max(depth,-hit.distance);
    }
    return depth;
  }
  function fraction(parts,obs,d){
    const speed=Math.hypot(...d);if(speed<1e-10)return 1;
    let f=1;
    for(const c of parts)for(const obstacle of obs){
      const near=c.contactCollider(obstacle,2*skin);
      if(near&&near.normal1.x*d[0]+near.normal1.y*d[1]+near.normal1.z*d[2]<=speed*.001)continue;
      if(near&&near.distance<=skin*.99){f=0;continue;}
      const hit=c.castCollider(v3(d),obstacle,zero,skin,1,false);
      if(hit&&hit.time_of_impact>=0)f=Math.min(f,hit.time_of_impact);
    }
    return f;
  }
  const verticalContact=(a,b)=>a.some(c=>b.some(d=>{
    const h=c.contactCollider(d,2*skin);return h&&h.distance<=2*skin&&h.normal1.z<-.8;
  }));
  const supported=o=>verticalContact(o.parts,obstacles(o));
  function settleLostSupport(active,before){
    for(const o of movers)if(o!==active&&before.get(o)&&!supported(o)){
      const d=[0,0,-o.p.z],f=fraction(o.parts,obstacles(o),d);
      o.p.z+=d[2]*f;sync();
    }
  }
  function refreshBalance(){
    const old=panGeometry(s.balance.offset),carried=new Set();
    for(const o of movers)if(o.p.z>=old.top-.02&&verticalContact(o.parts,[pan]))carried.add(o);
    // Include stacked objects: their weight is transmitted through the same pan.
    for(let n=0;n<movers.length;n++)for(const a of movers)if(!carried.has(a))
      for(const b of carried)if(a.p.z>b.p.z+.1&&verticalContact(a.parts,b.parts)){carried.add(a);break;}
    const load=[...carried].reduce((sum,o)=>sum+o.mass(),0);
    const target=comparatorMechanics(s.balance,load),next=panGeometry(target.offset);
    const d=[next.x-old.x,0,next.top-old.top];
    const outside=movers.filter(o=>!carried.has(o)).flatMap(o=>o.parts);
    let f=fraction([pan],outside,d);
    for(const o of carried)f=Math.min(f,fraction(o.parts,[...solids.filter(c=>c!==pan),...outside],d));
    s.balance.contact=f<.999999;
    s.balance.offset+=d[2]*f;
    const actual=panGeometry(s.balance.offset),delta=[actual.x-old.x,0,actual.top-old.top];
    pan.setTranslation({x:actual.x,y:actual.y,z:actual.top-BALANCE.panThickness/2});
    for(const o of carried)axes.forEach((k,i)=>o.p[k]+=delta[i]);
    sync();
  }
  let contactKey='',contact;
  function coupling(){const key=Object.values(pose).join(',');if(key!==contactKey){contact=thermalContact(s);contactKey=key;}return contact;}
  function audit(){
    const depth=penetration();s.maxPenetration=Math.max(s.maxPenetration,depth);
    return {model:'Rapier comparator; equilibrium fusion, two room boundaries, Fourier transfer and physical NTC thermometry',
      max_penetration:depth,max_recorded_penetration:s.maxPenetration,
      energy_residual:storedEnergy(s)-s.inputEnergy-s.excitationEnergy+s.heatLoss,...coupling()};
  }
  function translate(o,delta){
    const before=new Map(movers.map(m=>[m,supported(m)]));
    const end=delta.map((x,i)=>clamp(o.p[axes[i]]+x,...limits[axes[i]]));
    // A long convex/mesh sweep can return a conservative endpoint several
    // microns before contact. Re-query the remaining displacement from that
    // endpoint; every correction is itself collision-limited. The physical
    // skin and heat-contact range are unchanged.
    for(let n=0;n<4;n++){
      const d=end.map((x,i)=>x-o.p[axes[i]]),f=fraction(o.parts,obstacles(o),d);
      if(Math.hypot(...d)*f<1e-7)break;
      axes.forEach((k,i)=>o.p[k]+=d[i]*f);sync();
      // Stop at a resolved physical contact. Repeating from an already
      // resolved support can make the convex query choose a different face.
      const resolved=o.parts.some(c=>obstacles(o).some(b=>{const h=c.contactCollider(b,2*skin);
        return h&&h.distance<=skin+.0001&&h.normal1.x*d[0]+h.normal1.y*d[1]+h.normal1.z*d[2]>0;
      }));
      if(f===1||resolved)break;
    }
    settleLostSupport(o,before);refreshBalance();audit();
  }
  function rotate(action){
    const o=movers.find(x=>x.id===s.held);if(!o)return;
    const before=new Map(movers.map(m=>[m,supported(m)]));
    const start={...o.p},count=Math.max(1,Math.ceil(Math.max(...angles.map(k=>Math.abs(action[k]??0)))/.22));
    const apply=t=>{for(const k of angles)o.p[k]=start[k]+t*(action[k]??0);sync();};
    for(let i=1;i<=count;i++){
      apply(i/count);if(penetration()<=maxDepth)continue;
      let lo=(i-1)/count,hi=i/count;
      for(let j=0;j<17;j++){const mid=(lo+hi)/2;apply(mid);if(penetration()>maxDepth)hi=mid;else lo=mid;}
      apply(lo);break;
    }
    settleLostSupport(o,before);refreshBalance();audit();
  }
  function answer(a){
    const error={Tm:Math.abs(a.Tm-s.Tm),L:Math.abs(a.L/s.L-1)},tolerance={Tm:.35,L:.065};
    const ok=error.Tm<=tolerance.Tm&&error.L<=tolerance.L;
    s.result={submitted:a,error,tolerance,score:Number(ok)};s.phase=ok?'success':'failure';
  }
  // Print construction only; the reference acquires each separate record
  // through the renderer's current-view/legibility check, not these methods.
  const cardCalibration=()=>({Cs:Number(s.solidCapacity.toFixed(2)),Cl:Number(s.liquidCapacity.toFixed(2)),
    Cp:PLATE_CAPACITY,Cj:jacketCapacity(s),Cb:baseCapacity(s),Gx:sampleLink(s),
    G80:Number((sampleLink(s)*(1+60*BOND_ALPHA)).toFixed(3)),tauBase:BASE_RESPONSE,tauJacket:JACKET_RESPONSE,
    tare:CELL_TARE[crucible],standard:STANDARD_MASS});
  const ntcCalibration=()=>structuredClone(NTC);
  sync();
  if(penetration()>.0018){r.free();throw Error('Initial object intersects a fixture');}
  if(!initial.pose)translate(cup,[0,0,-340]);
  translate(standard,[0,0,-340]);refreshBalance();
  return {
    state:s,audit,answer,rotate,cardCalibration,ntcCalibration,
    // Private test certificate only; never a reference reading.
    certificate:()=>({...cardCalibration(),ntc:ntcCalibration(),m:Number(s.mass.toFixed(5))}),
    standardCertificate:()=>({mass:STANDARD_MASS}),
    balanceReading:()=>comparatorReading(s.balance),reading:()=>reading(s),
    pick(id){if(movers.some(o=>o.id===id))s.held=id;},
    move(d){const o=movers.find(x=>x.id===s.held);if(o)translate(o,d);},
    release(){const o=movers.find(x=>x.id===s.held);if(o){translate(o,[0,0,-340]);s.held=null;refreshBalance();}},
    turn(id,turns){if(id==='voltage')s.voltage=clamp(s.voltage+turns*7,0,14);
      else if(id==='excitation')s.excitation=clamp(s.excitation+turns*100,0,300);
      else{turnComparator(s.balance,id,turns);refreshBalance();audit();}},
    press(id){if(id==='power')s.power=!s.power;if(id==='meterReset'){s.meterZeroEnergy=s.inputEnergy;s.meterZeroTime=s.time;}},
    advance(seconds){integrate(s,seconds,coupling().conductance,lidConductance(s));},
    destroy(){r.free();},
  };
}
