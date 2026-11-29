import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {CH} from './constant-head-geometry.js';
import {buildConstantHeadSource} from './constant-head-source.js';
import {buildConstantHeadCollector} from './constant-head-collector.js';

const pose=(target,zoom,vertical=72,horizontal=0)=>({target:[...target],zoom,vertical,horizontal});
export const chMeterView=()=>pose(CH.console.screen,4.0,76);
export const chControlView=()=>pose([912,-145,90],3.15,74);
export const chCalibrationView=()=>pose(CH.plate,4.0,76);
export const chLevelView=()=>pose([231,17,470],2.25,8);
export const chOverflowView=()=>pose([171,64,540],4.3,18,-45);
export const chJetView=()=>pose([515,67,266],2.45,13,3);
export const chDiverterView=()=>pose([624,25,148],5.0,12);

export function makeConstantHeadRenderer(canvas,state,renderSize,read) {
 const stage=createStage(canvas,{renderSize}),h=hardware(stage),{root,box,cylinder,ring,texture,panel,materials:m}=stage;
 const mat={teal:stage.mat('#235f69',.42,.36),cream:stage.mat('#efe9d8',.1,.62),brass:stage.mat('#b7944e',.7,.3),
  glass:stage.mat('#d4eced',.05,.19),water:stage.mat('#169cc7',.08,.22),surface:stage.mat('#41bcd8',.12,.22)};
 for(const [name,opacity] of [['glass',.17],['water',.34],['surface',.7]]){mat[name].transparent=true;mat[name].opacity=opacity;mat[name].depthWrite=false;}
 const label=(text,size,p)=>h.print(root,text,size,p,'#253e47');
 box(root,[1260,650,18],[580,30,-26],m.bench);box(root,CH.base.size,CH.base.center,mat.cream);
 for(const yy of [-231,281])box(root,[1120,8,10],[580,yy,-5],mat.teal);
 label('B06 / CONSTANT-HEAD DISCHARGE',[348,15],[260,-218,1]);
 const source=buildConstantHeadSource(stage,mat,state),collector=buildConstantHeadCollector(stage,mat,state);
 h.housing(root,CH.console.size,CH.console.center,mat.teal,8);
 box(root,[284,204,1],[912,-125,88.5],mat.cream);
 label('HEAD • MASS • COLLECTION TIME',[267,10],[912,-28,89.2]);
 const z=CH.console.screen[2];
 CH.buttonIds.forEach((id,i)=>{
  const x=CH.buttonX[i],y=CH.buttonY;
  ring(root,10,12,2,[x,y,z+1],m.metal,'z');
  const b=cylinder(root,9.5,5,[x,y,z+4],i===0?mat.teal:m.black);stage.register(id,b,['press']);
  label(['FEED','BYPASS / 0','TARE','DUMP'][i],[50,8],[x,y-18,z+.2]);
 });
 box(root,[270,128,3],[912,-96,z+1],m.black);
 const lcd=texture(1024,510,()=>{});panel(root,[262,120],[912,-96,z+2.6],lcd);
 const plate=texture(1100,680,c=>{
  c.fillStyle='#e8dfc6';c.fillRect(0,0,1100,680);c.strokeStyle='#354951';c.lineWidth=5;c.strokeRect(10,10,1080,660);
  c.fillStyle='#253c46';c.font='bold 48px sans-serif';c.fillText('B06 | CONSTANT-HEAD / 20 °C',35,70);c.font='42px monospace';
  [`d = ${CH.holeMm.toFixed(3)} mm  ±0.005 mm`,`A = ${(CH.areaM2*1e4).toFixed(2)} cm²`,`ρ = 998.2 kg/m³   g = 9.80665 m/s²`,
   'OVERFLOW CREST: 240 mm','HOLE → CAPTURE: 100 mm / WIDTH 210 mm','h 0.1 mm / m 0.1 g / t 0.01 s','RECEIVER: 210 × 145 × 80 mm'].forEach((v,i)=>c.fillText(v,35,151+i*73,1030));
 });
 panel(root,[242,150],CH.plate,plate);
 // Real finite jet parcels, including startup and the airborne tail after shutoff.
 const jet=stage.mesh(root,new THREE.BufferGeometry(),stage.mat('#1486b4',.12,.2));
 function updateJet() {
  const positions=[],indices=[],K=10,N=3;
  for(const p of state.flight) {
   const delay=p.delayS;
   const lo=Math.max(0,state.t-(p.endS-delay)),hi=Math.min(p.impactS,state.t-(p.startS-delay));
   if(hi<=lo||p.flowM3s<=0)continue;
   const offset=positions.length/3;
   for(let i=0;i<=N;i++) {
    const t=lo+(hi-lo)*i/N,speed=Math.hypot(p.vx,CH.g*t),r=Math.sqrt(p.flowM3s/(Math.PI*speed))*1000;
    for(let k=0;k<K;k++) {
     const a=2*Math.PI*k/K,x=CH.nozzle[0]+p.vx*t*1000+r*Math.cos(a)*CH.g*t/speed;
     let z=CH.nozzle[2]-.5*CH.g*t*t*1000+r*Math.cos(a)*p.vx/speed;
     const W=CH.waste;
     if(!p.captured&&p.impactS<Math.sqrt(2*CH.nozzle[2]/1000/CH.g)&&x>=W.leftX&&x<=W.rightX)
      z=Math.max(z,W.rightZ+W.slope*(x-W.rightX));
     positions.push(x,CH.nozzle[1]+r*Math.sin(a),z);
    }
   }
   for(let i=0;i<N;i++)for(let k=0;k<K;k++){const a=offset+i*K+k,b=offset+i*K+(k+1)%K;indices.push(a,b,a+K,b,b+K,a+K);}
  }
  jet.visible=positions.length>0;
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();jet.geometry.dispose();jet.geometry=g;
 }
 let last='';
 function update() {
  const r=read();source.update(r);collector.update();updateJet();const text=JSON.stringify(r);
  if(lcd&&text!==last) {
   const c=lcd.canvas.getContext('2d');c.fillStyle='#d0e6d1';c.fillRect(0,0,1024,510);c.fillStyle='#193d37';c.textBaseline='middle';
   [['HEAD',r.headMm.toFixed(1),'mm'],['NET MASS',r.overload?'OL':r.massG.toFixed(1),'g'],['TIME',r.elapsedS.toFixed(2),'s']].forEach(([name,value,unit],i)=>{
    const y=69+i*118;c.textAlign='left';c.font='32px sans-serif';c.fillText(name,28,y);c.textAlign='right';c.font='bold 78px monospace';c.fillText(value,868,y);c.font='38px sans-serif';c.fillText(unit,998,y);
   });
   c.textAlign='left';c.font='28px monospace';c.fillText(`FEED SET ${r.feedMlS.toFixed(1)} mL/s  GATE ${r.gatePercent.toFixed(1)}%`,26,407);
   c.font='27px sans-serif';c.fillText(`${r.pump?'FEED ON':'FEED OFF'}  |  ${r.overflowing?'OVERFLOW':'NO OVERFLOW'}  |  ${r.timerRunning?'COLLECT / RUN':'BYPASS / HOLD'}`,26,476);
   lcd.texture.needsUpdate=true;last=text;
  }
 }
 root.traverse(o=>{if(o.geometry?.type==='PlaneGeometry'){o.castShadow=false;o.receiveShadow=false;if(o.material.map){o.material.polygonOffset=true;o.material.polygonOffsetFactor=-2;o.material.polygonOffsetUnits=-2;}}});
 return {render(view){update();stage.render(view);},hit:stage.hit,focus:stage.focus,controlPoint:stage.controlPoint,
  audit(){const r=state.clearanceReport;return {units:'mm',variant:state.variant,orificeDiameterMm:CH.holeMm,reservoirAreaCm2:CH.areaM2*1e4,
   freeSurfaceZ:CH.nozzle[2]+state.headM*1000,overflowCrestZ:CH.nozzle[2]+CH.crestMm,receiverClearanceMm:state.jet.clearanceMm,collectionFraction:state.jet.fraction,
   max_recorded_penetration:r.max_recorded_penetration,penetration_units:'mm',current_max_penetration:Math.max(0,...Object.values(r.current_clearance_mm).map(x=>-x)),
   worst_penetration:structuredClone(r.worst_penetration),geometry_tracking:{motion_sweeps:r.motion_sweeps,level_samples:r.level_samples,minimum_clearance_mm:structuredClone(r.minimum_recorded_clearance_mm)}};},destroy:stage.destroy};
}
