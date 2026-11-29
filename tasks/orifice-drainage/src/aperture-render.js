import {THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {AP,gaugeTrackY,plateY,plateExitX,tipX,serviceExitX} from './aperture.js';
import {layout} from './geometry.js';
const pose=(target,zoom,vertical=72,horizontal=0)=>({target,zoom,vertical,horizontal});
export const boreMeterView=()=>pose([562,-120,146],4.8,78);
export const serviceView=()=>pose([332,-62,254],3.8,27,65);
export const masterContactView=()=>pose([312,-140,253],25,0,-90);
export const apertureContactView=()=>pose([312,-75,254],25,18,35);
export const apertureReverseView=()=>pose([311.5,-75,254],25,15,-80);
export const masterPlateView=()=>pose([312,-140,283],14,12,90);
export const mountView=()=>pose([311,65,253],12,18,80);
export const boreSpecificationView=()=>pose([562,-212,74],6,8,0);
export const carrierScaleView=()=>pose([320,-5,307],7,6,90);
export const receiverDriveView=()=>pose([694,-211,47],9.2,12,0);

export function relievedInsertGeometry(diameterMm) {
 const R=diameterMm/2,t=AP.plateThicknessMm,e=AP.landMm;
 // Inner surface runs downward in the lathe profile: outward normals point
 // into the hole, and the downstream annulus faces the downstream viewer.
 const profile=[[R,-t],[R,-t+e],[R+(t-e)*AP.reliefSlope,0],[14,0],[14,-t],[R,-t]].reverse().map(([r,x])=>new THREE.Vector2(r,x));
 return new THREE.LatheGeometry(profile,96);
}

export function makeApertureRenderer(stage,state,native,certificate) {
 const h=hardware(stage),{root,box,cylinder,ring,mesh,texture,materials:m}=stage,L=layout('bench'),s=state.aperture;
 const teal=stage.mat('#32666b',.35,.42),brass=stage.mat('#ad9157',.62,.4),ivory=stage.mat('#ebe5d4',.1,.6),ruby=stage.mat('#9e2348',.3,.24);
 const panel=(parent,size,pos,tex,axis='z')=>{
  const p=stage.panel(parent,size,pos,tex,axis);if(p){p.castShadow=false;p.receiveShadow=false;}return p;
 };
 const label=(text,size,pos,axis='z')=>h.print(root,text,size,pos,'#1c3d43',axis);
 const ringY=(parent,inner,outer,length,pos,mat)=>{const o=ring(parent,inner,outer,length,pos,mat,'z');o.rotation.x=Math.PI/2;return o;};
 // Upstream valve body: a real 1.4 mm blade slot, not a blade in solid brass.
 ring(root,s.diameterMm/2,12,8.3,[L.nozzle[0]-7.85,65,250],brass,'x');
 ring(root,s.diameterMm/2,8,1.8,[L.nozzle[0]-1.4,65,250],brass,'x');
 ring(root,10,12,1.8,[L.nozzle[0]-1.4,65,250],brass,'x');
 ring(root,8,10,1.2,[L.nozzle[0]-1.7,65,250],brass,'x');
 ring(root,8,10,.6,[L.nozzle[0]-.8,65,250],m.rubber,'x');
 // Two pressure shoes retract axially and sideways, leaving the bore and
 // sideways withdrawal path unobstructed. Their inner faces touch the holder.
 const shoes=[-1,1].map(sign=>box(root,[3,8,4],[L.nozzle[0]+3.5,65,250+sign*12],m.metal));
 const carrier=new THREE.Group();root.add(carrier);
 const insertSteel=stage.mat({color:'#c8d0d7',metalness:.78,roughness:.4,flatShading:true});
 const insert=mesh(carrier,relievedInsertGeometry(s.diameterMm),insertSteel);insert.rotation.z=-Math.PI/2;
 ring(carrier,8,14,2,[1,0,0],teal,'x');
 box(carrier,[3,10,11],[1,0,19.5],teal);
 const carrierSleeve=ringY(carrier,3.15,4.5,12,[5,0,28],m.metal);
 // Parallel service guide: carrier has an actual sleeve with running clearance.
 cylinder(root,3,174,[L.nozzle[0]+5,0,278],m.metal,'y');
 for(const y of [-89,89]) {
  // The service-end column is behind the thin plate, keeping both contact
  // faces visible. The work-end column clears the reservoir and its cradle.
  box(root,[24,4,10],[L.nozzle[0]+(y<0?-4:9),y,278],teal);
  box(root,[8,8,273],[L.nozzle[0]+(y<0?-12:12),y,136.5],m.metal);
 }
 for(const y of [-82,72])ringY(root,3.05,5,2,[L.nozzle[0]+5,y,278],m.metal);
 const carrierScale=texture(700,130,c=>{
  c.fillStyle='#e6dfca';c.fillRect(0,0,700,130);c.fillStyle='#263e45';c.strokeStyle='#263e45';c.font='32px sans-serif';c.textAlign='center';
  for(let t=0;t<=140;t+=10){const x=350+(70-t)/155*700;c.beginPath();c.moveTo(x,85);c.lineTo(x,t%20===0?42:65);c.stroke();if(t%20===0)c.fillText(String(t),x,30);}
  c.fillText('CARRIER / mm',350,120);
 });
 panel(root,[155,28],[L.nozzle[0]+9,-5,307],carrierScale,'x');
 const carrierPointer=box(carrier,[.7,.8,27],[9.5,0,41.5],ruby);
 // Calibrated ring and certificate are separate from the unknown insert.
 ring(root,AP.masterMm/2,10,AP.masterLengthMm,[serviceExitX(L)-AP.masterLengthMm/2,AP.masterY,250],brass,'x');
 box(root,[5,9,235],[L.nozzle[0]-4,AP.masterY,117.5],teal);
 box(root,[5,12,10],[L.nozzle[0]-4,AP.masterY,236],teal);
 const masterCertificate=texture(620,500,c=>{
  c.fillStyle='#e8dfc6';c.fillRect(0,0,620,500);c.strokeStyle='#253c46';c.lineWidth=7;c.strokeRect(8,8,604,484);
  c.fillStyle='#253c46';c.textAlign='center';c.font='bold 69px sans-serif';c.fillText('MASTER RING',310,90);
  const t=certificate.text;
  c.font='72px monospace';c.fillText(`${t.masterMm} mm`,310,202);c.font='60px sans-serif';c.fillText(`±${t.masterToleranceMm} mm`,310,300);c.fillText(`${t.temperatureC} °C`,310,403);
 });
 box(root,[2,40,31],[serviceExitX(L)-1,AP.masterY,283],brass);
 native.panel('masterCertificate',root,[39,30],[serviceExitX(L)+.1,AP.masterY,283],masterCertificate,'x',[200,160]);
 box(root,[2,4,21],[serviceExitX(L)-1.5,AP.masterY,265],brass);
 box(root,[7,12,3],[serviceExitX(L)-3,AP.masterY,240],teal);
 // Gauge head on a manual two-station traverse. The slender stems fit inside
 // the two ruby spheres and do not add a hidden radius to the bore reading.
 const gauge=new THREE.Group();root.add(gauge);
 const head=new THREE.Group();gauge.add(head);
 box(head,[29,23,19],[L.nozzle[0]+57,0,258],teal);
 ringY(gauge,3.15,5,18,[L.nozzle[0]+76,0,236],m.metal);
 box(gauge,[20,16,9],[L.nozzle[0]+68,0,242],teal);
 for(const x of [L.nozzle[0]+61,L.nozzle[0]+69])box(gauge,[2,30,2],[x,0,247.5],m.metal);
 const contacts=[-1,1].map(sign=>{
  const group=new THREE.Group();head.add(group);
  mesh(group,new THREE.SphereGeometry(AP.tipRadiusMm,32,20),ruby);
  const stem=cylinder(group,AP.stemRadiusMm,AP.fineStemLengthMm,[AP.fineStemLengthMm/2,0,0],m.steel,'x');
  const arm=box(group,[1,2,4],[AP.fineStemLengthMm+.5,sign*1.05,0],m.steel);
  const shoe=box(group,[3,2,3.5],[1,sign*1.05,0],m.steel);
  return {group,stem,arm,shoe};
 });
 cylinder(root,3,101,[L.nozzle[0]+76,-107.5,236],m.metal,'y');
 for(const y of [-160,-55]) {
  box(root,[13,4,12],[L.nozzle[0]+76,y,236],teal);
  const bottom=0;
  box(root,[8,8,230-bottom],[L.nozzle[0]+76,y,(230+bottom)/2],m.metal);
 }
 for(const y of [-150,-65])ringY(root,3.05,5.5,2,[L.nozzle[0]+76,y,236],m.metal);
 label('MASTER',[37,8],[L.nozzle[0]+90,-140,241]);
 label('APERTURE',[40,8],[L.nozzle[0]+90,-75,241]);
 // Indicator/control console: native encoder reading and neutral mechanical states.
 // Labels specify travel; none reduces the readings to a diameter or coefficient.
 const consoleRoot=new THREE.Group();consoleRoot.position.x=150;root.add(consoleRoot);
 box(consoleRoot,[110,65,112],[412,-140,56],teal);
 h.housing(consoleRoot,[188,133,30],[412,-140,127],teal,5);
 box(consoleRoot,[183,128,1],[412,-140,143],ivory);
 const lcd=texture(1060,620,()=>{});
 box(consoleRoot,[170,80,2],[412,-126,144],m.black);
 native.panel('metrology',consoleRoot,[166,76],[412,-126,145.2],lcd,'z',[480,270]);
 const ids=['collar','carrier','traverse','cross','probe','bore'],knobs={};
 ids.forEach((id,i)=>{
  const x=336+i*30;const k=stage.knob(consoleRoot,[x,-181,148],9,'z');stage.register(id,k,['turn']);knobs[id]=k;
  h.print(consoleRoot,['SEAL','CARRIER','TRACK','CROSS','PROBE','SPREAD'][i],[28,6],[x,-198,144],'#1c3d43');
 });
 h.print(consoleRoot,'ENCODER COMPARATOR   3–6 mm',[174,8],[412,-80,144],'#1c3d43');
 const specs=texture(1100,350,c=>{
  c.fillStyle='#e7dec5';c.fillRect(0,0,1100,350);c.fillStyle='#284148';c.font='35px monospace';
  [`BALL Ø${(2*AP.tipRadiusMm).toFixed(2)} mm   STEM Ø${(2*AP.stemRadiusMm).toFixed(2)} mm`].forEach((v,i)=>c.fillText(v,20,43+i*56,1060));
 });
 panel(consoleRoot,[181,57],[412,-212,74],specs,'y');
 box(consoleRoot,[188,7,64],[412,-208,73],teal);
 // Exposed flexible drive shafts route around, not over, the native display.
 h.cable(root,[[491,-181,135],[465,-212,96],[300,-200,175],[L.nozzle[0]+6,-89,275]],m.rubber,1.4);
 h.cable(root,[[599,-181,135],[662,-212,96],[438,-225,188],[L.nozzle[0]+76,-155,222]],m.rubber,1.4);
 let last='';
 function update(indication) {
  const a=state.aperture,r=indication.text;
  carrier.position.set(plateExitX(a,L),plateY(a,L),250);carrierSleeve.position.x=5-(1-a.collar);carrierPointer.position.x=9.5-(1-a.collar);
  shoes.forEach(o=>{o.position.x=L.nozzle[0]+3.5+2*(1-a.collar);o.position.y=65+(1-a.collar)*22;});
  gauge.position.y=gaugeTrackY(a);head.position.y=a.crossMm+a.crossDatumMm;
  for(let i=0;i<contacts.length;i++) {
   const {group,arm,shoe}=contacts[i],x=tipX(a,L),length=L.nozzle[0]+42.5-x;
   group.position.set(x,0,250+(i?1:-1)*(a.spanMm/2-AP.tipRadiusMm));
   arm.scale.x=length-AP.fineStemLengthMm;arm.position.x=(length+AP.fineStemLengthMm)/2;shoe.position.x=length+1.5;
  }
  h.spin(knobs.collar,-a.collar/AP.collarPitch*2*Math.PI);h.spin(knobs.carrier,-a.carrierMm/AP.carrierPitchMm*2*Math.PI);
  h.spin(knobs.traverse,-a.trackMm/AP.trackPitchMm*2*Math.PI);h.spin(knobs.cross,-a.crossMm/AP.crossPitchMm*2*Math.PI);
  h.spin(knobs.probe,-a.probeMm/AP.probePitchMm*2*Math.PI);h.spin(knobs.bore,-a.spanMm/AP.spreadPitchMm*2*Math.PI);
  const key=JSON.stringify(r);
  if(lcd&&key!==last) {
   const c=lcd.canvas.getContext('2d');c.setTransform(1060/166,0,0,620/76,0,0);
   c.fillStyle='#e3ece0';c.fillRect(0,0,166,76);c.fillStyle='#1c413b';c.textBaseline='middle';
   const cx=34,cy=31;c.lineWidth=.35;c.strokeStyle='#1c413b';
   c.beginPath();c.arc(cx,cy,25,0,2*Math.PI);c.stroke();
   for(let i=0;i<50;i++) {
    const a=2*Math.PI*i/50,inner=i%5===0?20:22;
    c.beginPath();c.moveTo(cx+inner*Math.sin(a),cy-inner*Math.cos(a));c.lineTo(cx+24*Math.sin(a),cy-24*Math.cos(a));c.stroke();
    if(i%5===0){c.textAlign='center';c.font='3.5px sans-serif';c.fillText(String(i),cx+16*Math.sin(a),cy-16*Math.cos(a));}
   }
   const angle=2*Math.PI*Number(r.division)/50;c.strokeStyle='#b62f46';c.lineWidth=.75;
   c.beginPath();c.moveTo(cx,cy);c.lineTo(cx+20.5*Math.sin(angle),cy-20.5*Math.cos(angle));c.stroke();
   c.fillStyle='#253d42';c.beginPath();c.arc(cx,cy,1.4,0,2*Math.PI);c.fill();
   c.font='3.5px sans-serif';c.textAlign='center';c.fillText('0.01 mm / div',34,3.3);
   c.fillStyle='#182d31';c.fillRect(13,60,43,10);c.fillStyle='#e1ead9';c.font='bold 8px monospace';c.fillText(r.revolutions,34.5,65.5);
   c.fillStyle='#1c413b';c.font='3.5px sans-serif';c.fillText('REV',64,65);c.fillText('0.5 mm / rev',34,73.4);
   c.strokeStyle='#82958b';c.lineWidth=.25;c.beginPath();c.moveTo(75,2);c.lineTo(75,74);c.stroke();
   c.textAlign='left';c.font='bold 4.2px sans-serif';c.fillText(r.station,80,7);
   c.font='3.9px monospace';
   [r.clutch,`PROBE ${r.probeMm} / 10.00 mm`,`TRACK ${r.trackMm} / 65.0 mm`,`CROSS ${r.crossMm} mm`,`CARRIER ${r.carrierMm} / 140.0 mm`,`SEAL ${r.collarPercent}% ${r.sealed}`].forEach((v,i)=>c.fillText(v,80,17+i*10.4,83));
   c.setTransform(1,0,0,1,0,0);lcd.texture.needsUpdate=true;last=key;
  }
 }
 return {update};
}
