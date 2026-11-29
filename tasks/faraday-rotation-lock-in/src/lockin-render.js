import {createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {AC} from './lockin-geometry.js';
import {observeACMotion} from './lockin-world.js';
import {buildACOptics} from './lockin-optics.js';
import {createACAudit} from './lockin-mechanics.js';

export function makeLockinRenderer(canvas,state,renderSize,readDisplay){
 const stage=createStage(canvas,{renderSize}),{root,materials:m,box,cylinder,ring,texture,panel}=stage;
 const h=hardware(stage),L=AC.layout,checks=[],screens=[],knobs={},caps={};
 const navy=stage.mat('#244e67',.48,.36),cream=stage.mat('#e7dfcc',.1,.65),green=stage.mat('#489760',.15,.4);
 const red=stage.mat('#af4238',.2,.4),yellow=stage.mat('#d4a231',.15,.5);
 const label=(text,size,pos,color='#253e48')=>h.print(root,text,size,pos,color);
 box(root,L.base.size,L.base.center,m.bench);
 for(const x of [30,1170])box(root,[14,660,18],[x,10,-5],m.black);
 function enclosure(spec,title){
  h.housing(root,spec.size,spec.center,navy,9);
  const top=spec.center[2]+spec.size[2]/2;
  const face={size:[spec.size[0]-6,spec.size[1]-6,2],center:[spec.center[0],spec.center[1],top+1]};
  const object=box(root,face.size,face.center,cream);object.name='faceplate-'+spec.center[0];checks.push({object,box:face});
  void 0;
 }
 enclosure(L.driver,'AC CURRENT DRIVER');enclosure(L.receiver,'DUAL-PHASE LOCK-IN  /  OPTICAL INPUT');
 function screen(pos,w,ht,draw){
  box(root,[w+9,ht+9,5],[pos[0],pos[1],pos[2]-3],m.black);
  const tex=texture(1024,Math.round(1024*ht/w),()=>{});
  if(tex){const p=panel(root,[w,ht],pos,tex);p.castShadow=false;screens.push({tex,draw});}
 }
 function base(c,title){
  const w=c.canvas.width,ht=c.canvas.height;c.fillStyle='#0d292e';c.fillRect(0,0,w,ht);
  c.fillStyle='#bcefd4';c.textAlign='left';c.textBaseline='middle';c.font=`600 ${ht*.10}px sans-serif`;
  return {w,ht};
 }
 function line(c,key,value,y,w,ht,size=.195){
  c.font=`${ht*size}px monospace`;c.textAlign='left';c.fillText(key,w*.035,ht*y);
  c.textAlign='right';c.fillText(value,w*.965,ht*y,w*(key.length>2?.76:.82));
 }
 const sign=(v,n)=>(v<0?'−':'+')+Math.abs(v).toFixed(n);
 screen(L.fieldScreen,280,102,(c,r)=>{
  const {w,ht}=base(c,'SHUNT RMS');
  line(c,'I',r.currentRmsA.toFixed(3)+' A rms',.32,w,ht);

  line(c,'φI',r.currentPhaseDeg===null?'—':sign(r.currentPhaseDeg,2)+'°',.76,w,ht,.135);
  c.font=`${ht*.098}px monospace`;c.textAlign='left';
  c.fillText(`137.000 Hz   SET ${r.setA.toFixed(3)} A   ${r.power?'ON':'OFF'}  ${r.polarity>0?'+':'−'}`,w*.035,ht*.94);
 });
 screen(L.dcScreen,180,94,(c,r)=>{
  const {w,ht}=base(c,'OPTICAL POWER  /  µW');
  line(c,'DC µW',r.overload?'OL':r.dcUW.toFixed(3),.37,w,ht,.185);
  line(c,'REF µW',r.referenceUW.toFixed(3),.67,w,ht,.185);
  c.textAlign='left';c.font=`${ht*.087}px sans-serif`;
 });
 screen(L.xyScreen,226,94,(c,r)=>{
  const {w,ht}=base(c,'1f  /  µW rms');
  line(c,'X µW rms',r.overload?'OL':sign(r.xUW,3),.36,w,ht,.24);
  line(c,'Y µW rms',r.overload?'OL':sign(r.yUW,3),.69,w,ht,.24);
  c.textAlign='left';c.font=`${ht*.093}px sans-serif`;
 });
 screen(L.settingsScreen,170,94,(c,r)=>{
  const {w,ht}=base(c,'ENCODER / REFERENCE / FILTER');
  line(c,'α',r.angleDeg.toFixed(2)+'°',.34,w,ht,.18);
  line(c,'φ',sign(r.phaseDeg,2)+'°',.60,w,ht,.18);
  line(c,'τ',r.timeConstantS.toFixed(3)+' s',.86,w,ht,.18);
 });
 const names={current:['I RMS','0.25 A / rev'],analyzer:['ANALYZER','10° / rev'],phase:['REF PHASE','30° / rev'],tau:['TIME CONST.','0.2 s / rev']};
 for(const id of Object.keys(names)){
  const p=L.controls[id],dial=texture(512,512,c=>{
   c.clearRect(0,0,512,512);c.strokeStyle='#3a505a';c.lineWidth=3;
   for(let j=0;j<50;j++){const a=j*Math.PI/25,inner=j%5?218:198;c.beginPath();
    c.moveTo(256+inner*Math.sin(a),256+inner*Math.cos(a));c.lineTo(256+242*Math.sin(a),256+242*Math.cos(a));c.stroke();}
  });
  const face=panel(root,[73,73],[p[0],p[1],94.25],dial);
  if(face){face.material.transparent=true;face.castShadow=false;face.userData.ignoreRay=true;}
  const mount=ring(root,18,27,2,[p[0],p[1],98],m.metal,'z');mount.name=id+'-mount';
  checks.push({object:mount,origin:[p[0],p[1],98],axis:2,radius:27,inner:18,lo:-1,hi:1});
  const shaft=cylinder(root,8,7,[p[0],p[1],99],m.black);shaft.name=id+'-shaft';shaft.userData.jointFor=[id];
  knobs[id]=h.dialKnob(root,p,AC.knobRadius);knobs[id].name=id+'-knob';stage.register(id,knobs[id],['turn']);
  void 0;void 0;
 }
 for(const id of ['power','reverse']){
  const p=L.controls[id],mount=cylinder(root,12,3,[p[0],p[1],96.5],m.metal);mount.name=id+'-mount';
  checks.push({object:mount,origin:[p[0],p[1],96.5],axis:2,radius:12,lo:-1.5,hi:1.5});
  const stem=cylinder(root,5,4,[p[0],p[1],99],m.black);stem.name=id+'-plunger';stem.userData.jointFor=[id];
  caps[id]=cylinder(root,9,5,p,id==='power'?green:red);stage.register(id,caps[id],['press']);
  void 0;
 }
 const lamp=stage.mat('#3a5348',.1,.4);cylinder(root,3,2,[279,-204,96],lamp);
 // This is a physical electrical reference cable, upstream of the reversing
 // switch. The PLL follows this oscillator, not the specimen or its response.
 const from=h.terminal(root,[378,-260,95],yellow),to=h.terminal(root,[483,-260,95],yellow);
 void 0;void 0;
 const referenceCable=h.cable(root,[from,[378,-281,110],[386,-295,110],[410,-314,80],
  [440,-312,77],[474,-295,110],[483,-281,110],to],yellow,2.1);
 referenceCable.name='electrical-reference-cable';
 const optics=buildACOptics(stage);checks.push(...optics.checks);
 const plate=L.plate,r0=readDisplay();
 box(root,[plate.size[0]+3,plate.size[1]+3,1],[plate.center[0],plate.center[1],plate.center[2]-.6],m.metal);
 for(const dx of [-114,114])box(root,[14,69,3],[plate.center[0]+dx,105,plate.center[2]-2.1],m.metal);
 const tex=texture(1600,340,c=>{
  c.fillStyle='#eee6ce';c.fillRect(0,0,1600,340);c.fillStyle='#203b43';c.textAlign='center';c.textBaseline='middle';
  c.font='600 65px sans-serif';c.fillText(`L = ${r0.lengthMM.toFixed(1)} mm   |   λ = 532 nm`,800,61);
  c.font='48px sans-serif';c.fillText(`a = ${AC.coil.length} mm   R = ${AC.coil.radius} mm   N = ${AC.coil.turns}`,800,210);
 });
 panel(root,plate.size,plate.center,tex);
 box(root,[340,22,1.3],[755,-313,.8],navy);void 0;
 const moving={...knobs,...caps,rotor:optics.rotor},audit=createACAudit(stage,state,moving,checks);
 let last='';
 function sync(){
  const r=readDisplay();for(const id of Object.keys(knobs))h.spin(knobs[id],Math.PI/2-2*Math.PI*state.winding[id]);
  optics.rotor.rotation.x=state.analyzerDeg*Math.PI/180;
  caps.power.position.z=L.controls.power[2]-(state.power?AC.buttonTravel:0);
  caps.reverse.position.z=L.controls.reverse[2]-(state.polarity<0?AC.buttonTravel:0);
  lamp.color.set(state.power?'#6be49b':'#3a5348');lamp.emissive.set(state.power?'#194b2e':'#000000');
  const key=JSON.stringify(r);if(key!==last)for(const s of screens){s.draw(s.tex.canvas.getContext('2d'),r);s.tex.texture.needsUpdate=true;}
  last=key;optics.update(r);
 }
 sync();audit.record();const unsubscribe=observeACMotion(state,()=>{sync();audit.record();});
 return {...stage,render(view){sync();stage.render(view);},audit:audit.report,physicsReport:audit.report,
  auditWork:audit.work,acceptMechanicalPose(){audit.record(true);},destroy(){unsubscribe();stage.destroy();}};
}
