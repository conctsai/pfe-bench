import {THREE} from '../shared/stage.js';
import {PLATE,quaternion} from './geometry.js';
import {DOCK,DIELECTRIC} from './dock-spec.js';
export {DOCK} from './dock-spec.js';

// Conductive graph excludes dielectric bulk (leakage is bounded below).
// Protected dock source: wrong polarity or a bridged pair supplies no power.
function network(pins){
  const edges=[['supply+','pin+'],['supply-','pin-'],['pad+','cell+'],['pad-','cell-']];
  pins.forEach((p,i)=>{if(p.electrode)edges.push([i===0?'pin+':'pin-',p.electrode]);});
  const reaches=(a,b)=>{const seen=new Set([a]);let changed=true;
    while(changed){changed=false;for(const [u,v]of edges)if(seen.has(u)!==seen.has(v)){
      seen.add(u);seen.add(v);changed=true;
    }}return seen.has(b);
  };
  const shorted=reaches('supply+','supply-');
  return {edges,shorted,connected:!shorted&&reaches('supply+','cell+')&&reaches('supply-','cell-'),
    isolatedBodies:['heaterMetal','baseMetal'],
    // Conservative full-pad area, shortest dielectric thickness; each pad
    // to its supporting metal has at least this resistance.
    isolationResistanceMin:DIELECTRIC.rhoMin*DIELECTRIC.cellThickness*1e-3/(Math.PI*(DOCK.returnOuter*1e-3)**2)};
}
export function dockContacts(s){
  if(!s.pose)return {connected:true,pins:[]}; // standalone thermal test fixture
  const q=quaternion(s.pose),inv=q.clone().invert();
  const normal=new THREE.Vector3(0,0,1).applyQuaternion(q);
  const origin=new THREE.Vector3(0,0,DOCK.padZ).applyQuaternion(q)
    .add(new THREE.Vector3(s.pose.x,s.pose.y,s.pose.z));
  const pins=[0,DOCK.returnX].map((dx,i)=>{
    const x=PLATE.x+dx,y=PLATE.y;
    let gap=Infinity,radial=Infinity;
    if(normal.z>.1){
      const z=origin.z-(normal.x*(x-origin.x)+normal.y*(y-origin.y))/normal.z;
      gap=z-PLATE.top;
      const p=new THREE.Vector3(x-origin.x,y-origin.y,z-origin.z).applyQuaternion(inv);
      radial=Math.hypot(p.x,p.y);
    }
    const footprint=radial<=(s.instrument.crucible==='hex'?20:22)-DOCK.tip;
    const touching=normal.z>.995&&gap>=0&&gap<=DOCK.travel;
    const electrode=!touching?null:radial+DOCK.tip<=DOCK.centreRadius?'pad+':
      radial-DOCK.tip>=DOCK.returnInner&&radial+DOCK.tip<=DOCK.returnOuter?'pad-':null;
    const extension=footprint&&gap>=0?Math.min(DOCK.travel,gap):DOCK.travel;
    return {x,y,extension,electrode,contact:electrode===(i===0?'pad+':'pad-')};
  });
  return {...network(pins),pins};
}
export function makeDockRenderer(st,world,cup,h){
  const {root,cylinder,mesh}=st;
  const gold=new THREE.MeshStandardMaterial({color:'#c29c3a',roughness:.45,metalness:.65,side:THREE.DoubleSide});
  // Flush 1-um inlays in the full 0.20-mm dielectric face. Rendering bias
  // resolves coplanar material boundaries only; physical z is exactly zero.
  const padGold=gold.clone();Object.assign(padGold,{polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  for(const g of [new THREE.CircleGeometry(DOCK.centreRadius,48),new THREE.RingGeometry(DOCK.returnInner,DOCK.returnOuter,64)]){
    const p=mesh(cup,g,padGold,[0,0,DOCK.padZ]);p.castShadow=false;p.receiveShadow=false;
  }
  const tips=[0,DOCK.returnX].map(dx=>
    cylinder(root,DOCK.tip,DOCK.pinLength,[PLATE.x+dx,PLATE.y,PLATE.top+DOCK.travel-DOCK.pinLength/2],gold));
  h.print(root,'Al2O3 FACE 0.60 mm',[70,3.3],[PLATE.x,PLATE.y-37.06,32],'#233536','y');
  h.print(root,'CELL FACE 0.20 mm / FLUSH PADS',[70,2.8],[PLATE.x,PLATE.y-37.06,28],'#233536','y');
  h.print(root,'NTC + / -  ISOLATED FEEDTHROUGHS',[88,3],[PLATE.x,PLATE.y-45.56,6],'#e6edf2','y');
  h.print(root,'24 V  /  SHORT & REVERSE PROTECTED',[88,2.6],[PLATE.x,PLATE.y-45.56,2],'#e6edf2','y');
  return {update(){dockContacts(world.state).pins.forEach((p,i)=>{
    tips[i].position.z=PLATE.top+p.extension-DOCK.pinLength/2;
  });}};
}
