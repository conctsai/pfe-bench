import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,LAYOUTS,onFace} from './geometry.js';
export {scopeView,sourceView,specimenView,recorderPlateView} from './geometry.js';

const signed=x=>x===null?'----':`${x<0?'−':'+'}${Math.abs(x).toFixed(3)}`;
export function makeRenderer(canvas,state,renderSize,readDisplay) {
 const stage=createStage(canvas,{renderSize}),h=hardware(stage);
 const {root,box,cylinder,ring,panel,texture,materials:m}=stage,L=LAYOUTS[state.variant];
 const teal=stage.mat('#286b70',.4,.35),cream=stage.mat('#ece4ce',.12,.63);
 const red=stage.mat('#b23d32',.22,.4),amber=stage.mat('#dfa833',.35,.4);
 const blue=stage.mat('#3277a7',.25,.42),gold=stage.mat('#bf9e50',.7,.3);
 const displays=[],knobs=[];
 box(root,G.benchSize,G.benchCenter,m.bench);
 box(root,[1100,10,32],[555,319,-5],m.black);
 const print=(parent,text,size,p,color='#263f46')=>h.print(parent,text,size,p,color);
 function enclosure(desc,title,color) {
  const g=new THREE.Group();g.position.set(...desc.anchor);g.rotation.x=desc.tilt*Math.PI/180;root.add(g);
  const [w,hh,d]=desc.size;
  h.housing(g,[w,hh,d],[0,0,-d/2],color,10);
  box(g,[w-7,hh-7,2],[0,0,1],cream);
  print(g,title,[w-35,11],[0,hh/2-14,2.2]);
  for(const x of [-w/2+12,w/2-12])for(const y of [-hh/2+12,hh/2-12])stage.bolt(g,[x,y,2.3],2.1);
  for(let i=0;i<10;i++)box(g,[1,8,28],[w/2+.2,-70+i*15,-d*.55],m.ink);
  for(const s of [-1,1])h.cable(g,[[s*(w/2-5),65,-32],[s*(w/2+20),55,-32],[s*(w/2+20),-55,-32],[s*(w/2-5),-65,-32]],m.rubber,5);
  box(root,[w*.78,138,12],[desc.anchor[0],desc.anchor[1]+40,6],m.black);
  return g;
 }
 const source=enclosure(L.source,state.variant==='bench'?'FE–ST / bench  •  HV SINE SOURCE':'FE–ST / module  •  FERROELECTRIC ANALYZER',teal);
 const scope=state.variant==='bench'?enclosure(L.scope,'SAWYER–TOWER  •  DIFFERENTIAL X–Y RECORDER',m.black):source;
 const faces={source,scope,conditioner:root};
 function display(parent,desc,draw) {
  const [x,y,z]=desc.center,[w,hh]=desc.size;
  box(parent,[w+9,hh+9,4],[x,y,z],m.black);
  box(parent,[w+2,hh+2,1],[x,y,z+2.3],m.metal);
  const tex=texture(1152,Math.round(1152*hh/w),()=>{});
  const face=panel(parent,[w,hh],[x,y,z+3],tex);
  if(face)face.castShadow=false;
  if(tex)displays.push({tex,draw});
 }
 function scopeScreen(c,r) {
  const w=c.canvas.width,hh=c.canvas.height;
  c.fillStyle='#061d25';c.fillRect(0,0,w,hh);
  c.textBaseline='middle';c.textAlign='left';
  c.fillStyle='#dcefe6';c.font='bold 32px sans-serif';
  c.fillText(`Xo–Yo   ${r.hold?'HOLD':r.ground?'GND':'RUN'}`,25,31);
  c.textAlign='right';c.fillStyle='#85cdb8';c.font='25px monospace';
  c.fillText(`POINT ${String(r.cursor).padStart(3,'0')} / 512`,w-24,31);
  c.textAlign='center';c.fillStyle='#ffad7e';c.font='bold 25px monospace';
  const overload=[r.overrangeX?'X':'',r.overrangeY?'Y':''].filter(Boolean).join('/');
  c.fillText(overload?`ADC ${overload} OVR`:r.viewClipped?'VIEW CLIP':r.acquisition.ground?'GND CAPTURE':r.acquisition.calibration?'CAL DATA':'LOG OUTPUTS',w*.55,31);
  c.textAlign='left';c.font='28px sans-serif';c.fillStyle='#a8c8d1';
  c.fillText(`Xo  ${r.xScale.toFixed(1)} V/div       Yo  ${r.yScale.toFixed(1)} V/div`,25,78);
  const q={x:86,y:142,w:w-124,h:hh-280};
  const xy=p=>[q.x+q.w*(.5+p.X/(10*r.xScale)),q.y+q.h*(.5-p.Y/(8*r.yScale))];
  c.lineWidth=1.5;
  for(let i=0;i<=10;i++){
   c.strokeStyle=i===5?'#91b6b4':'#254c56';c.beginPath();
   c.moveTo(q.x+i*q.w/10,q.y);c.lineTo(q.x+i*q.w/10,q.y+q.h);c.stroke();
  }
  for(let i=0;i<=8;i++){
   c.strokeStyle=i===4?'#91b6b4':'#254c56';c.beginPath();
   c.moveTo(q.x,q.y+i*q.h/8);c.lineTo(q.x+q.w,q.y+i*q.h/8);c.stroke();
  }
  c.font='23px monospace';c.fillStyle='#a8c8d1';c.textAlign='right';
  const axisNumber=v=>Number(v.toFixed(1)).toString();
  for(const j of [-4,-2,0,2,4])c.fillText(axisNumber(j*r.yScale),q.x-13,q.y+q.h*(.5-j/8));
  c.textAlign='left';c.fillText('Yo [V]',25,q.y-24);
  c.textAlign='center';
  for(const j of [-4,-2,0,2,4])c.fillText(axisNumber(j*r.xScale),q.x+q.w*(.5+j/10),q.y+q.h+22);
  c.textAlign='right';c.fillText('Xo [V]',q.x+q.w,q.y+q.h+22);
  c.save();c.beginPath();c.rect(q.x,q.y,q.w,q.h);c.clip();
  const trace=state.trace;
  if(trace.length){
   c.strokeStyle='#66f2a3';c.lineWidth=3;c.beginPath();
   trace.forEach((p,i)=>{const [x,y]=xy(p);if(i)c.lineTo(x,y);else c.moveTo(x,y);});c.stroke();
   c.strokeStyle='#ffad7e';c.beginPath();
   for(let i=1;i<trace.length;i++){
    const a=trace[i-1],b=trace[i];
    if(a.overX||a.overY||b.overX||b.overY){c.moveTo(...xy(a));c.lineTo(...xy(b));}
   }
   c.stroke();
   if(trace.length===1||r.acquisition.ground){const [x,y]=xy(trace[0]);c.fillStyle='#66f2a3';c.beginPath();c.arc(x,y,5,0,Math.PI*2);c.fill();}
  }else{
   c.fillStyle='#7cabae';c.font='32px sans-serif';c.fillText('NO CAPTURE',q.x+q.w/2,q.y+q.h/2-28);
  }
  if(r.X!==null){
   const [x,y]=xy({X:r.X,Y:r.Y});
   c.setLineDash([8,9]);c.lineWidth=1.5;c.strokeStyle='#ffc463';c.beginPath();
   c.moveTo(x,q.y);c.lineTo(x,q.y+q.h);c.moveTo(q.x,y);c.lineTo(q.x+q.w,y);c.stroke();c.setLineDash([]);
   c.lineWidth=3;c.beginPath();c.arc(x,y,8,0,Math.PI*2);c.stroke();
  }
  c.restore();c.textAlign='left';c.fillStyle='#ffd081';c.font='bold 37px monospace';
  c.fillText(`Xo ${signed(r.X)} V${r.overX?' OVR':''}`,26,hh-71);
  c.fillText(`Yo ${signed(r.Y)} V${r.overY?' OVR':''}`,w*.515,hh-71);
  c.fillStyle='#a7c5c6';c.font='23px sans-serif';
  const a=r.acquisition;
  const capture=a.ground?'GND':a.calibration?`CAL 4.000 V / ${a.frequencyHz?.toFixed(1)} Hz`:`${a.amplitudeV?.toFixed(1)} Vpk / ${a.frequencyHz?.toFixed(1)} Hz`;
  const footer=!r.ready?'NO COMPLETE CAPTURE  •  512 intervals  •  1 mV':`CAP ${capture}  •  REC X ${a.xScale.toFixed(1)} / Y ${a.yScale.toFixed(1)} V/div`;
  c.fillText(footer,24,hh-22,w-48);
 }
 display(scope,L.display,scopeScreen);
 display(source,L.sourceDisplay,(c,r)=>{
  const w=c.canvas.width,hh=c.canvas.height;
  c.fillStyle='#182b2a';c.fillRect(0,0,w,hh);c.textAlign='left';c.textBaseline='middle';
  c.fillStyle=r.power?'#96f2b4':'#edbd7b';c.font=`bold ${hh*.13}px sans-serif`;
  c.fillText(r.power?'HV ON   •   SINE':'HV OFF   •   SETPOINT',w*.05,hh*.14);
  c.fillStyle='#e2eed5';c.font=`${hh*.28}px monospace`;
  c.fillText(`${r.amplitudeV.toFixed(1)} Vpk`,w*.05,hh*.44);
  c.fillText(`${r.frequencyHz.toFixed(1)} Hz`,w*.05,hh*.76);
 });
 const names={amplitude:'AMPLITUDE',frequency:'FREQUENCY',cursor:'TRACE CURSOR',trimX:'X ZERO',trimY:'Y ZERO',power:'HV ON/OFF',ground:'GND / XY',hold:'RUN / HOLD',xScale:'X V/div',yScale:'Y V/div',calibration:'BR/CAL',calibrationAxis:'XY/X/Y'};
 for(const [id,d] of Object.entries(L.controls)){
  const g=faces[d.face],[x,y,z]=d.p;
  if(['amplitude','frequency','cursor','trimX','trimY'].includes(id)){
   const small=id.startsWith('trim'),radius=small?11:20;
   ring(g,radius+1,radius+4,2,[x,y,3],m.metal,'z');
   const k=h.dialKnob(g,d.p,radius);stage.register(id,k,['turn']);knobs.push({id,k,stationaryTop:4});
   const isModule=state.variant==='module';
   const labelY=y-radius-12;
   print(g,names[id],[small?49:86,small?7:8],[x,labelY,2.2]);
   const pitch={amplitude:'40 V / rev',frequency:'5 Hz / rev',cursor:'64 pts / rev',trimX:'0.1 V / rev',trimY:'0.2 V / rev'}[id];
   print(g,pitch,[small?48:82,6],[x,labelY-10,2.2]);
   if(!small && id!=='cursor')print(g,id==='amplitude'?'0–420 Vpk':'1–50 Hz',[82,6],[x,labelY-20,2.2]);
  }else{
   const selector=id==='calibration'||id==='calibrationAxis';
   cylinder(g,selector?10:11,2,[x,y,selector?52:3.1],m.metal);
   const cap=cylinder(g,8,4,d.p,id==='power'?red:id==='hold'?amber:m.black);
   stage.register(id,cap,['press']);
   if(selector)print(g,names[id],[28,5.8],[x,y-14,51.2],'#e6e4d9');
   else print(g,names[id],[60,7.5],[x,y-19,2.2]);
  }
 }
 const legendY=state.variant==='bench'?-116:-102;
 print(scope,'Xo / Yo : LOG CONDITIONER OUTPUTS',[318,8],[-60,legendY,2.2]);
 if(state.variant==='bench')print(scope,'FULL SCALE: X ±5 div   Y ±4 div   •   INPUT ±12 V',[322,6.5],[-60,-129,2.2]);
 print(source,'REFERENCE: 5.0 Hz / 420 Vpk',[state.variant==='bench'?184:194,7],
  state.variant==='bench'?[0,118,2.2]:[207,155,2.2]);
 const lamp=stage.mat('#393528',.05,.4);
 const power=L.controls.power;
 cylinder(faces[power.face],3,1.5,[power.p[0]+18,power.p[1],3.5],lamp);

 // A fixed, guarded Sawyer–Tower bridge. The removable specimen carrier
 // bears the actual electrode area and ceramic thickness, not an answer.
 const [fx,fy,fz]=L.fixture.center,[fw,fh,fd]=L.fixture.size,ft=fz+fd/2;
 h.housing(root,[fw,fh,fd],[fx,fy,fz],state.variant==='bench'?m.black:teal,7);
 box(root,[fw-8,fh-8,2],[fx,fy,ft+1],cream);
 print(root,state.variant==='bench'?'ST–1  •  GUARDED SPECIMEN BRIDGE':'ST–M  •  DOCKED SPECIMEN CASSETTE',[fw-38,8],[fx,fy+fh/2-12,ft+2.2]);
 const k=state.engraving;
 box(root,[101,66,3],[fx-66,fy+9,ft+4],m.white);
 for(const dx of [-109,-23])for(const dy of [-16,35])stage.bolt(root,[fx+dx,fy+dy,ft+6],1.3);
 print(root,'FE CERAMIC',[58,7],[fx-48,fy+30,ft+5.6]);
 print(root,`A = ${k.areaMM2.toFixed(2)} mm²`,[88,8],[fx-66,fy+1,ft+5.6]);
 print(root,`t = ${k.thicknessMM.toFixed(3)} mm`,[88,8],[fx-66,fy-12,ft+5.6]);
 const radius=Math.sqrt(k.areaMM2/Math.PI),sx=fx-96,sy=fy+24;
 box(root,[17,17,3],[sx,sy,ft+7],m.white);
 cylinder(root,radius,.05,[sx,sy,ft+8.55],gold);
 cylinder(root,radius+1,k.thicknessMM,[sx,sy,ft+8.575+k.thicknessMM/2],cream);
 cylinder(root,radius,.04,[sx,sy,ft+8.595+k.thicknessMM],gold);
 const topContact=[sx-radius*.8,sy,ft+8.62+k.thicknessMM],bottomContact=[sx+radius,sy,ft+8.55];
 const terminal=(parent,p,color,text,ink='#263f46',width=37)=>{
  const end=h.terminal(parent,p,color);
  if(text)print(parent,text,[width,7],[p[0],p[1]-16,p[2]+.2],ink);
  return end;
 };
 const hv=terminal(root,[fx-fw/2+21,fy+13,ft+2],red,'HV');
 const node=terminal(root,[fx+2,fy+23,ft+2],amber,'VCs');
 const gnd=terminal(root,[fx+fw/2-22,fy+10,ft+2],m.black,'GND');
 h.cable(root,[hv,[fx-143,fy+40,ft+17],[sx-9,sy+4,ft+12],topContact],red,.9);
 h.cable(root,[bottomContact,[sx+13,sy+18,ft+11],[fx-14,fy+43,ft+9],node],gold,.7);
 // Reference capacitor: fixed tolerance is engraved on the component body.
 box(root,[54,43,25],[fx+76,fy+16,ft+15],blue);
 print(root,'Cs  •  PP FILM',[47,6],[fx+76,fy+31,ft+27.6],'#edf6ec');
 print(root,`${k.seriesUF.toFixed(3)} µF`,[48,9],[fx+76,fy+18,ft+27.6],'#ffffff');
 print(root,'±0.5%   630 V',[48,6],[fx+76,fy+5,ft+27.6],'#e6ede7');
 h.cable(root,[node,[fx+28,fy+24,ft+15],[fx+49,fy+16,ft+15]],gold,1);
 h.cable(root,[[fx+103,fy+16,ft+15],[fx+125,fy+20,ft+15],gnd],gold,1);
 // High-impedance differential attenuator explicitly senses BOTH electrodes.
 box(root,[68,23,8],[fx-129,fy-41,ft+6],teal);
 print(root,'DIFF  ÷100',[61,7],[fx-129,fy-41,ft+10.2],'#e5f5ed');
 h.cable(root,[topContact,[sx-14,sy-11,ft+10],[fx-156,fy-19,ft+8],[fx-153,fy-36,ft+8]],blue,.4);
 h.cable(root,[bottomContact,[sx-11,sy-13,ft+9],[fx-148,fy-21,ft+7],[fx-145,fy-36,ft+8]],m.rubber,.4);
 const bufferOut=[fx-99,fy-41,ft+11];
 print(root,'FE → Cs → GND    •    X: DIFF /100    Y: Cs',[fw-20,7],[fx+4,fy-fh/2+12,ft+2.2]);
 const poly=stage.mat('#b7e9ee',.05,.2);poly.transparent=true;poly.opacity=.12;poly.depthWrite=false;
 const cover=box(root,[122,83,1.6],[fx-64,fy+9,ft+39],poly);cover.castShadow=false;
 for(const dx of [-122,-6])for(const dy of [-29,47]){
  cylinder(root,1.6,32,[fx+dx,fy+dy,ft+22],m.metal);
  stage.bolt(root,[fx+dx,fy+dy,ft+40],1.7);
 }
 print(root,'HV',[13,5.5],[fx-117,fy-22,ft+40],'#425a5b');
 // Public surfaces, with no enlarged hit proxies. Cable paths avoid controls.
 const mod=state.variant==='module';
 const outLocal=mod?[269,-140,3]:[49,-116,3];
 const retLocal=mod?[304,-140,3]:[89,-116,3];
 const xLocal=mod?[140,-143,3]:[-182,-153,3];
 const yLocal=mod?[204,-143,3]:[-100,-153,3];
 const out=onFace(L.source,terminal(source,outLocal,red,mod?'HV':'OUT'));
 const ret=onFace(L.source,terminal(source,retLocal,m.black,mod?'0':'RET'));
 const xin=onFace(L.scope,terminal(scope,xLocal,blue,'X'));
 const yin=onFace(L.scope,terminal(scope,yLocal,amber,'Y'));
 h.cable(root,[out,[out[0],out[1]-24,out[2]+17],[fx-fw/2-25,fy+75,ft+18],hv],red,2.1);
 h.cable(root,[ret,[ret[0]+18,ret[1]-38,ret[2]-5],[343,-304,17],[fx+fw/2+24,-304,17],gnd],m.rubber,1.9);
 // A real buffered conditioner is wired between the bridge and scope.
 const cal=readDisplay().conditioning,cz=51;
 h.housing(root,[238,154,46],[213,-209,25],teal,6);
 box(root,[230,146,2],[213,-209,49],m.black);
 for(const x of [102,324])for(const y of [-140,-278])stage.bolt(root,[x,y,cz],1.5);
 print(root,'BIPOLAR LOG CONDITIONER',[208,9],[213,-145,cz],'#e9dab2');
 print(root,'BUF → RC → BUF → RC → LOG',[192,6.5],[213,-168,cz],'#dce8df');
 print(root,'K 1.000 V',[135,8],[213,-195,cz],'#e7eddf');
 
 print(root,`0 ↔ ${cal.calibrationV.toFixed(3)} V`,[174,6.5],[231,-244,cz],'#c2d9d7');
 print(root,'1 mV   512/CYCLE',[172,6],[231,-276,cz],'#c2d9d7');
 const selectorLamp=stage.mat('#354036',.05,.4);
 cylinder(root,2.3,1.5,[127,-259,52],selectorLamp);
 const cxIn=terminal(root,[112,-177,50],blue,'x IN','#d6e8ef',24);
 const cyIn=terminal(root,[112,-219,50],amber,'y IN','#e8dec4',24);
 const cxOut=terminal(root,[314,-177,50],blue,'Xo','#d6e8ef',24);
 const cyOut=terminal(root,[314,-219,50],amber,'Yo','#e8dec4',24);
 h.cable(root,[bufferOut,[438,-282,50],[82,-309,30],[78,-178,64],cxIn],blue,1.5);
 h.cable(root,[node,[fx+28,fy-72,65],[342,-293,67],[80,-295,67],[78,-224,64],cyIn],amber,1.5);
 h.cable(root,[cxOut,[347,-151,80],[430,-105,100],[xin[0]-22,xin[1]-30,xin[2]+16],xin],blue,1.5);
 h.cable(root,[cyOut,[350,-218,82],[600,-90,108],[yin[0]+12,yin[1]-35,yin[2]+18],yin],amber,1.5);

 let maxPenetration=0;
 function sync(){
  const pitches={amplitude:G.amplitude.pitch,frequency:G.frequency.pitch,cursor:G.cursor.pitch,trimX:G.trimX.pitch,trimY:G.trimY.pitch};
  const values={amplitude:state.amplitudeV,frequency:state.frequencyHz,cursor:state.cursor,trimX:state.trimX,trimY:state.trimY};
  for(const a of knobs){h.spin(a.k,Math.PI/2-2*Math.PI*values[a.id]/pitches[a.id]);maxPenetration=Math.max(maxPenetration,a.stationaryTop-(a.k.position.z-3.5),0);}
  lamp.color.set(state.power?'#ed7947':'#42382d');lamp.emissive.set(state.power?'#802205':'#000000');
  selectorLamp.color.set(state.calibration?'#7ee8a0':'#354036');selectorLamp.emissive.set(state.calibration?'#194c26':'#000000');
  const r=readDisplay();
  for(const d of displays){d.draw(d.tex.canvas.getContext('2d'),r);d.tex.texture.needsUpdate=true;}
 }
 const render=stage.render;
 return {...stage,render(view){sync();render(view);},audit(){return {
  max_recorded_penetration:maxPenetration,
  scope:'mm; full rotating knob envelopes against faceplate mounting rings. Fixed housing joints and electrical terminal contacts excluded.',
  topology:'HV → ferroelectric → Cs → ground; bridge / 4 V CAL selector → buffered two-pole RC → bipolar diode LOG → Xo,Yo → scope ADC',
  adcResolutionV:G.adcQuantumV,controls:[...stage.targets.keys()],variant:state.variant,
 };}};
}
