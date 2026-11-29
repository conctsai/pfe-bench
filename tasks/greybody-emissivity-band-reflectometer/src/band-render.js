import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {B} from './band-geometry.js';
import {buildBandOptics} from './band-hardware.js';

export function makeBandRenderer(canvas,state,renderSize=[1280,720],readDisplay) {
 const stage=createStage(canvas,{renderSize}),h=hardware(stage);
 const {root,box,cylinder,texture,panel,materials:m}=stage;
 const teal=stage.mat('#284e58',.4,.42),cream=stage.mat('#e5dfcb',.12,.68),red=stage.mat('#a44933',.3,.5);
 const print=(text,size,pos,color='#263f45')=>h.print(root,text,size,pos,color);
 box(root,B.bench.size,B.bench.center,m.bench);
 box(root,[1530,12,27],[630,339,-10],teal);
 for(const x of [-105,1365])box(root,[22,566,12],[x,32,-29],m.rubber);
 function enclosure(spec,title) {
  h.housing(root,spec.size,spec.center,teal,9);
  const [x,y,z]=spec.center,top=z+spec.size[2]/2;
  box(root,[spec.size[0]-4,spec.size[1]-4,2],[x,y,top+1],cream);
  print(title,[spec.size[0]-24,10],[x,y+spec.size[1]/2-12,top+2.2]);
 }
 enclosure(B.sourceBox,'BR-3');
 enclosure(B.meterBox,'LOCK-IN');
 const optics=buildBandOptics(stage,h),screens=[],knobs={},lamps={};
 function display(spec,draw) {
  const [x,y,z]=spec.center,[w,ht]=spec.size;
  box(root,[w+8,ht+8,3],[x,y,z-1],m.black);
  box(root,[w+2,ht+2,1],[x,y,z+1],m.metal);
  const tex=texture(1280,Math.round(1280*ht/w),()=>{});
  const p=panel(root,[w,ht],[x,y,z+1.6],tex);if(p)p.castShadow=false;
  if(tex)screens.push({tex,draw,last:null});
 }
 function screen(c,title) {
  const w=c.canvas.width,ht=c.canvas.height;c.fillStyle='#142e34';c.fillRect(0,0,w,ht);
  c.strokeStyle='#4e7a7b';c.lineWidth=3;c.strokeRect(8,8,w-16,ht-16);
  c.fillStyle='#bcd6c9';c.textAlign='left';c.textBaseline='middle';
  c.font=`600 ${ht*.072}px sans-serif`;c.fillText(title,w*.04,ht*.08);
  return {w,ht};
 }
 const volts=(v,r)=>!r.hasReading?'--':v===null?'OL':(v>=0?'+':'')+v.toFixed(2);
 display(B.sourceFace,(c,r)=>{
  const {w,ht}=screen(c,'SOURCE');
  c.fillStyle='#f2dfa6';c.font=`600 ${ht*.174}px monospace`;
  c.fillText('P  '+r.driveW.toFixed(1)+' W',w*.04,ht*.255);
  c.fillText('T '+r.sourceK.toFixed(1)+' K',w*.04,ht*.445);
  c.fillStyle='#c2e0d5';c.font=`600 ${ht*.125}px monospace`;
  const b=B.bands.find(b=>b.id===r.band);
  c.fillText(b?`${b.id}   ${b.lowUM}–${b.highUM} µm`:'BETWEEN FILTERS',w*.04,ht*.63);
  c.font=`${ht*.076}px monospace`;
  c.fillText('ANGLE '+r.filterDeg.toFixed(1)+' → '+r.filterSetDeg.toFixed(1)+' deg',w*.04,ht*.765);
  c.font=`${ht*.075}px sans-serif`;
  c.fillText(r.sourceOn?'HEATER ON':'HEATER OFF',w*.04,ht*.87);
  c.font=`${ht*.067}px monospace`;
  c.fillText('f '+r.frequencyHz.toFixed(1)+'→'+r.frequencySetHz.toFixed(1)+' Hz  φ '+r.phaseDeg.toFixed(1)+'°',w*.04,ht*.957);
 });
 display(B.meterFace,(c,r)=>{
  const {w,ht}=screen(c,'LOCK-IN / HOLD / 0.01 mV');
  c.fillStyle='#c2e0d5';c.font=`600 ${ht*.075}px monospace`;
  c.fillText('X / mV',w*.27,ht*.175);c.fillText('Y / mV',w*.64,ht*.175);
  const rows=[['D',r.detectorXMV,r.detectorYMV],['M',r.monitorXMV,r.monitorYMV],
   ['ZD',r.zeroDXMV,r.zeroDYMV],['ZM',r.zeroMXMV,r.zeroMYMV]];
  rows.forEach(([label,x,y],i)=>{
   c.fillStyle=i<2?'#f6dda2':'#bad7c4';c.font=`600 ${ht*.109}px monospace`;
   c.fillText(label==='D'?(r.readingChannel==='DOWN'?'D↓':'D↑'):label,w*.04,ht*(.29+.132*i));
   c.fillText(volts(x,r),w*.25,ht*(.29+.132*i));c.fillText(volts(y,r),w*.62,ht*(.29+.132*i));
  });
  c.fillStyle='#c2e0d5';c.font=`${ht*.063}px monospace`;
  const stamp=r.hasReading?`${r.readingHeadC.toFixed(1)}°C ${r.readingFrequencyHz.toFixed(1)}Hz φ${r.readingPhaseDeg.toFixed(1)}°`:'--';
  c.fillText('HOLD '+r.readingBand+' '+r.readingStation+' '+stamp,w*.04,ht*.805);
  c.fillText(r.band+' '+r.station+' '+(r.seated?'SEATED':'UNSEATED')+' X'+r.slideMM.toFixed(1)+' Z'+r.liftMM.toFixed(1)+' mm',w*.04,ht*.895);
  c.fillText('SHUT '+r.shutter+' / '+r.interlock+'  CAP '+r.capMM.toFixed(1)+' mm',w*.04,ht*.967);
  c.fillText('C'+(r.hasReading?r.readingCapMM.toFixed(1):'--'),w*.82,ht*.175);
 });
 function button(id,label,color,radius=12,labelWidth=72) {
  const p=B.controls[id],g=new THREE.Group();g.position.set(...p);root.add(g);
  cylinder(g,radius+3,2,[0,0,-5],m.metal);cylinder(g,radius,6,[0,0,-1],color);stage.register(id,g,['press']);
  print(label,[labelWidth,8],[p[0],p[1]-29,116.2]);
  const lm=stage.mat('#294e46',.1,.5);lamps[id]=lm;cylinder(root,2.5,1.5,[p[0]+21,p[1]+2,117],lm);
 }
 button('power','HEAT',red,12,36);button('shutter','SHUTTER',m.black);button('slide','X',teal);
 button('capture','READ',red,10,32);
 button('channel','D ↑ / ↓',teal,9,32);
 function dial(id,label,pitch,radius=20,labelWidth=72) {
  const p=B.controls[id];cylinder(root,radius+4,2,[p[0],p[1],118],m.metal);
  const tex=texture(512,512,c=>{
   c.clearRect(0,0,512,512);c.strokeStyle='#415357';
   for(let j=0;j<40;j++){const a=j/40*2*Math.PI-Math.PI/2;c.lineWidth=j%4?2:4;c.beginPath();
    c.moveTo(256+(j%4?208:189)*Math.cos(a),256+(j%4?208:189)*Math.sin(a));
    c.lineTo(256+232*Math.cos(a),256+232*Math.sin(a));c.stroke();}
  });
  const p0=panel(root,[radius*3.45,radius*3.45],[p[0],p[1],116.1],tex);
  if(p0){p0.material.transparent=true;p0.userData.ignoreRay=true;p0.castShadow=false;}
  knobs[id]=h.dialKnob(root,p,radius);stage.register(id,knobs[id],['turn']);
  print(label,[labelWidth,8],[p[0],p[1]-36,116.2]);print(pitch,[labelWidth+8,7],[p[0],p[1]-46,116.2]);
 }
 dial('drive','DRIVE / W','5 W / rev');dial('filter','FILTER / deg','120° / rev');dial('lift','Z LIFT / mm','2 mm / rev  ·  0–12');
 dial('frequency','f / Hz','5 Hz / rev',14,36);dial('phase','φ / deg','30° / rev',13,34);
 dial('cap','CAP / mm','6 mm / rev',12,32);
 function sync() {
  const r=readDisplay(),key=JSON.stringify(r);
  for(const s of screens)if(key!==s.last){s.draw(s.tex.canvas.getContext('2d'),r);s.tex.texture.needsUpdate=true;s.last=key;}
  h.spin(knobs.drive,Math.PI/2-2*Math.PI*(state.driveW-10)/5);
  h.spin(knobs.filter,Math.PI/2-2*Math.PI*state.filterSetDeg/120);
  h.spin(knobs.lift,Math.PI/2-2*Math.PI*state.liftSetMM/2);
  h.spin(knobs.frequency,Math.PI/2-2*Math.PI*state.frequencySetHz/B.chopperPitchHz);
  h.spin(knobs.phase,Math.PI/2-2*Math.PI*state.phaseDeg/B.phasePitchDeg);
  h.spin(knobs.cap,Math.PI/2-2*Math.PI*state.capSetMM/B.capPitchMM);
  for(const [id,on] of Object.entries({power:r.sourceOn,shutter:r.shutterOpen,slide:r.slideSetMM===120,capture:r.hasReading})){
   lamps[id].color.set(on?'#8dcbac':'#294e46');lamps[id].emissive.set(on?'#163c2d':'#000000');}
  optics.sync(state);
 }
 function audit(){optics.sync(state);return {...optics.audit(state),display:readDisplay(),
  controllerStops:{filterDeg:[0,240],slideMM:[0,B.slideTravel],liftMM:[0,12],shutterMM:[0,22],capMM:[0,42]}};}
 const baseRender=stage.render;sync();audit();
 return {...stage,render(view){sync();audit();baseRender(view);},audit};
}
