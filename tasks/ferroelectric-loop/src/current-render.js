import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {C,L,onFace} from './current-geometry.js';
const signed=(x,d=3)=>x===null?'----':`${x<0?'−':'+'}${Math.abs(x).toFixed(d)}`;

export function makeCurrentRenderer(canvas,state,renderSize,readDisplay) {
 const stage=createStage(canvas,{renderSize}),h=hardware(stage);
 const {root,box,cylinder,ring,panel,texture,materials:m}=stage;
 const blue=stage.mat('#315f7c',.4,.38),cream=stage.mat('#eee7d4',.1,.65);
 const red=stage.mat('#ba3f31',.2,.42),amber=stage.mat('#dca334',.25,.38);
 const teal=stage.mat('#2c756e',.35,.4),gold=stage.mat('#c4a352',.65,.33);
 const displays=[],knobs=[],envelopes=[];
 const print=(parent,text,size,pos,color='#273f47')=>h.print(parent,text,size,pos,color);
 box(root,[1120,650,24],[555,0,-12],m.bench);box(root,[1100,10,32],[555,319,-5],m.black);
 function enclosure(desc,title,color) {
  const g=new THREE.Group();g.position.set(...desc.anchor);g.rotation.x=desc.tilt*Math.PI/180;root.add(g);
  const [w,hh,d]=desc.size;
  h.housing(g,[w,hh,d],[0,0,-d/2],color,10);box(g,[w-7,hh-7,2],[0,0,1],cream);
  print(g,title,[w-32,11],[0,hh/2-14,2.2]);
  for(const x of [-w/2+12,w/2-12])for(const y of [-hh/2+12,hh/2-12])stage.bolt(g,[x,y,2.3],2.1);
  for(let i=0;i<10;i++)box(g,[1,8,27],[w/2+.2,-70+i*15,-d*.55],m.ink);
  box(root,[w*.78,132,12],[desc.anchor[0],desc.anchor[1]+38,6],m.black);
  return g;
 }
 const source=enclosure(L.source,'FE–CI  •  BIPOLAR HV SOURCE',blue);
 const scope=enclosure(L.scope,'CURRENT INTEGRATION  •  DUAL ADC / CHARGE MATH',m.black),faces={source,scope};
 function display(parent,desc,draw) {
  const [x,y,z]=desc.center,[w,hh]=desc.size;
  box(parent,[w+9,hh+9,4],[x,y,z],m.black);box(parent,[w+2,hh+2,1],[x,y,z+2.3],m.metal);
  const tex=texture(1280,Math.round(1280*hh/w),()=>{});
  const face=panel(parent,[w,hh],[x,y,z+3],tex);if(face)face.castShadow=false;
  if(tex)displays.push({tex,draw});
 }
 function scopeScreen(c,r) {
  const w=c.canvas.width,hh=c.canvas.height,charge=r.page==='charge';
  c.fillStyle='#071e28';c.fillRect(0,0,w,hh);c.textBaseline='middle';c.textAlign='left';
  c.fillStyle='#e0eee7';c.font='bold 34px sans-serif';
  c.fillText(charge?'CHARGE  /  Q–V':'CURRENT  /  I–V',25,31);
  c.textAlign='right';c.font='28px monospace';c.fillStyle=r.clipped?'#ff9c7e':'#89d3bc';
  c.fillText(r.overload?'ADC OVERLOAD':r.clipped?'CLIPPED':`${r.hold?'HOLD':'RUN'}  ${r.acquisition.kind.toUpperCase()}`,w-25,31);
  c.textAlign='left';c.fillStyle='#aacbd3';c.font='27px sans-serif';
  const scale=charge?r.qScale:r.iScale,unit=charge?'µC':'V';
  c.fillText(`X ${r.xScale.toFixed(1)} V/div    ${charge?'Q':'U'} ${scale.toFixed(charge?1:2)} ${unit}/div`,25,79);
  c.textAlign='right';c.fillText(`${String(r.cursor).padStart(4,'0')} / 1024`,w-25,79);
  const q={x:85,y:123,w:w-125,h:hh-370};
  const xy=p=>[q.x+q.w*(.5+p.X/(10*r.xScale)),q.y+q.h*(.5-(charge?p.Q:p.U)/(8*scale))];
  c.lineWidth=1.5;
  for(let j=0;j<=10;j++){
   c.strokeStyle=j===5?'#88b5b4':'#234a58';c.beginPath();
   c.moveTo(q.x+j*q.w/10,q.y);c.lineTo(q.x+j*q.w/10,q.y+q.h);c.stroke();
  }
  for(let j=0;j<=8;j++){
   c.strokeStyle=j===4?'#88b5b4':'#234a58';c.beginPath();
   c.moveTo(q.x,q.y+j*q.h/8);c.lineTo(q.x+q.w,q.y+j*q.h/8);c.stroke();
  }
  c.fillStyle='#a1c6ce';c.font='23px monospace';c.textAlign='right';
  for(const j of [-4,-2,0,2,4])c.fillText((j*scale).toFixed(scale<.5?1:0),q.x-14,q.y+q.h*(.5-j/8));
  c.textAlign='center';
  for(const j of [-4,-2,0,2,4])c.fillText((j*r.xScale).toFixed(0),q.x+q.w*(.5+j/10),q.y+q.h+22);
  c.save();c.beginPath();c.rect(q.x,q.y,q.w,q.h);c.clip();
  const trace=state.trace.filter(p=>!charge||p.Q!==null);
  if(trace.length){
   c.strokeStyle=charge?'#6df1a7':'#75d5ff';c.lineWidth=3;c.beginPath();
   trace.forEach((p,j)=>{const [x,y]=xy(p);if(j)c.lineTo(x,y);else c.moveTo(x,y);});c.stroke();
   if(trace.length===1){const [x,y]=xy(trace[0]);c.fillStyle='#75d5ff';c.beginPath();c.arc(x,y,6,0,2*Math.PI);c.fill();}
   const p={X:r.X,U:r.U,Q:r.Q};
   const [x,y]=xy(p);c.strokeStyle='#ffc468';c.lineWidth=1.5;c.setLineDash([9,9]);c.beginPath();
   c.moveTo(x,q.y);c.lineTo(x,q.y+q.h);c.moveTo(q.x,y);c.lineTo(q.x+q.w,y);c.stroke();c.setLineDash([]);
   c.lineWidth=3;c.beginPath();c.arc(x,y,8,0,2*Math.PI);c.stroke();
  }else{
   c.fillStyle='#91b2bb';c.font='30px sans-serif';
   c.fillText('NO CAPTURE',q.x+q.w/2,q.y+q.h/2);
  }
  c.restore();c.textAlign='left';c.fillStyle='#ffd18a';c.font='bold 43px monospace';
  c.fillText(`X ${signed(r.X)} V`,28,hh-189);
  c.fillText(`${charge?'Q':'U'} ${signed(charge?r.Q:r.U)} ${unit}`,w*.51,hh-189);
  c.font='27px monospace';c.fillStyle='#abcbd0';
  if(charge){
   c.fillText(`G ${r.conductanceNS.toFixed(1)} nS    Q0 ${signed(r.qZeroUC)} µC`,28,hh-131);
   c.fillText(`CYCLE DC ${r.closed?'ON ':'OFF'} ${signed(r.biasUA)} µA   drift ${signed(r.driftUC)} µC`,28,hh-86,w-52);
  }else{
   const k=r.engraving;
   c.fillText(`Rt ${(k.transimpedanceOhm/1000).toFixed(3)} kΩ    ADC 1 mV`,28,hh-131);
   c.fillText(r.acquisition.kind==='cycle'?`Δt ${r.dtMS.toFixed(4)} ms   t ${r.timeMS.toFixed(3)} ms   G ${r.conductanceNS.toFixed(1)} nS`:
    `DC / ZERO aperture 10 ms    G ${r.conductanceNS.toFixed(1)} nS`,28,hh-86,w-52);
  }
  c.font='25px sans-serif';c.fillStyle='#82b5bf';
  const a=r.acquisition;
  const footer=!r.ready?'NO CAPTURE':a.ground?'INPUTS GROUNDED':
   `CAPTURE ${a.mode.toUpperCase()}  ${a.amplitudeV.toFixed(1)} V  /  ${a.frequencyHz.toFixed(1)} Hz`;
  c.fillText(footer,26,hh-33,w-52);
 }
 display(scope,L.display,scopeScreen);
 display(source,L.sourceDisplay,(c,r)=>{
  const w=c.canvas.width,hh=c.canvas.height;c.fillStyle='#16312e';c.fillRect(0,0,w,hh);
  c.textAlign='left';c.textBaseline='middle';c.fillStyle=r.power?'#98f0b7':'#e4bb7c';c.font=`bold ${hh*.12}px sans-serif`;
  c.fillText(`${r.power?'HV ON':'HV OFF'}  •  ${r.mode.toUpperCase()}`,w*.05,hh*.15);
  c.fillStyle='#e6efdc';c.font=`${hh*.24}px monospace`;
  c.fillText(`${r.amplitudeV.toFixed(1)} ${r.mode==='sine'?'Vpk':'Vdc'}`,w*.05,hh*.45);
  c.fillText(`${r.frequencyHz.toFixed(1)} Hz`,w*.05,hh*.76);
 });
 const names={amplitude:'AMPLITUDE',frequency:'FREQUENCY',power:'HV ON/OFF',mode:'SINE / ±DC',ground:'GND / INPUT',hold:'RUN / HOLD',cursor:'TRACE CURSOR',page:'I / ∫I',trimX:'X ZERO',trimI:'I ZERO',leakage:'LEAK G',qZero:'Q0',xScale:'X V/div',yScale:'U / Q div',close:'CYCLE DC'};
 const pitches={amplitude:'40 V / rev',frequency:'5 Hz / rev',cursor:'128 pts / rev',trimX:'0.1 V / rev',trimI:'0.1 V / rev',leakage:'20 nS / rev',qZero:'2 µC / rev'};
 const limits={amplitude:'0–420 V',frequency:'1–50 Hz',cursor:'0–1024',leakage:'0–400 nS',qZero:'±20 µC'};
 for(const [id,d] of Object.entries(L.controls)){
  const g=faces[d.face],[x,y,z]=d.p;
  if(pitches[id]){
   const small=id.startsWith('trim'),radius=small?11:id==='cursor'?22:19;
   ring(g,radius+1,radius+4,2,[x,y,3],m.metal,'z');
   const k=h.dialKnob(g,d.p,radius);stage.register(id,k,['turn']);knobs.push({id,k,stationaryTop:4});
   envelopes.push({face:d.face,x,y,radius:radius+.9});
   print(g,names[id],[small?57:88,small?7:8],[x,y-radius-12,2.2]);
   print(g,pitches[id],[small?58:85,6],[x,y-radius-23,2.2]);
   if(limits[id])print(g,limits[id],[81,6],[x,y-radius-33,2.2]);
  }else{
   cylinder(g,11,2,[x,y,3.1],m.metal);
   const cap=cylinder(g,8,4,d.p,id==='power'?red:id==='close'?teal:id==='hold'?amber:m.black);
   stage.register(id,cap,['press']);envelopes.push({face:d.face,x,y,radius:8});
   print(g,names[id],[64,7],[x,y-19,2.2]);
  }
 }
 print(source,'5.0 Hz / 420 Vpk',[191,7],[0,128,2.2]);
 print(scope,'1024 APERTURES / CYCLE',[127,7],[219,-64,2.2]);
 const lamp=stage.mat('#443a2a',.05,.4),pwr=L.controls.power.p;
 cylinder(source,3,1.5,[pwr[0]+18,pwr[1],3.5],lamp);

 // Guarded ceramic with geometrically correct active electrode area/thickness.
 const [fx,fy,fz]=L.fixture.center,[fw,fh,fd]=L.fixture.size,ft=fz+fd/2;
 h.housing(root,[fw,fh,fd],[fx,fy,fz],blue,7);box(root,[fw-8,fh-8,2],[fx,fy,ft+1],cream);
 print(root,'CI–1  •  VIRTUAL-EARTH CURRENT FIXTURE',[fw-34,8],[fx,fy+fh/2-12,ft+2.2]);
 const k=state.engraving;
 box(root,[104,66,3],[fx-68,fy+9,ft+4],m.white);
 for(const dx of [-113,-23])for(const dy of [-16,35])stage.bolt(root,[fx+dx,fy+dy,ft+6],1.3);
 print(root,'FE CERAMIC',[58,7],[fx-49,fy+30,ft+5.6]);
 print(root,`A = ${k.areaMM2.toFixed(2)} mm²`,[91,8],[fx-68,fy+1,ft+5.6]);
 print(root,`t = ${k.thicknessMM.toFixed(3)} mm`,[91,8],[fx-68,fy-12,ft+5.6]);
 const radius=Math.sqrt(k.areaMM2/Math.PI),sx=fx-100,sy=fy+24;
 box(root,[17,17,3],[sx,sy,ft+7],m.white);
 cylinder(root,radius,.05,[sx,sy,ft+8.55],gold);
 cylinder(root,radius+1,k.thicknessMM,[sx,sy,ft+8.575+k.thicknessMM/2],cream);
 cylinder(root,radius,.04,[sx,sy,ft+8.595+k.thicknessMM],gold);
 const top=[sx-radius*.8,sy,ft+8.62+k.thicknessMM],bottom=[sx+radius,sy,ft+8.55];
 const terminal=(parent,p,color,text)=>{
  const end=h.terminal(parent,p,color);print(parent,text,[38,7],[p[0],p[1]-16,p[2]+.2]);return end;
 };
 const hv=terminal(root,[fx-fw/2+21,fy+13,ft+2],red,'HV');
 const input=terminal(root,[fx+2,fy+23,ft+2],amber,'I IN');
 const gnd=terminal(root,[fx+fw/2-22,fy+10,ft+2],m.black,'GND');
 h.cable(root,[hv,[fx-147,fy+41,ft+18],[sx-8,sy+5,ft+12],top],red,.9);
 h.cable(root,[bottom,[sx+15,sy+18,ft+11],[fx-14,fy+43,ft+9],input],gold,.7);
 // A transimpedance module replaces Cs completely, with an engraved feedback R.
 box(root,[83,46,24],[fx+81,fy+14,ft+14],teal);
 print(root,'TIA • VIRTUAL GND',[76,6],[fx+81,fy+29,ft+26.2],'#dcefe9');
 print(root,`Rt = ${(k.transimpedanceOhm/1000).toFixed(3)} kΩ`,[76,8.5],[fx+81,fy+14,ft+26.2],'#ffffff');
 print(root,'U = +Rt I',[73,7],[fx+81,fy+1,ft+26.2],'#dcefe9');
 h.cable(root,[input,[fx+26,fy+24,ft+15],[fx+39.5,fy+14,ft+15]],gold,1);
 h.cable(root,[[fx+122.5,fy+9,ft+11],[fx+139,fy+11,ft+10],gnd],m.rubber,1);
 const currentOut=[fx+117,fy+34,ft+21];cylinder(root,3,2,currentOut,amber);
 box(root,[69,23,8],[fx-129,fy-41,ft+6],blue);
 print(root,'DIFF ÷100',[62,7],[fx-129,fy-41,ft+10.2],'#e5f3ed');
 h.cable(root,[top,[sx-14,sy-11,ft+10],[fx-157,fy-20,ft+8],[fx-152,fy-36,ft+8]],blue,.4);
 h.cable(root,[bottom,[sx-11,sy-13,ft+9],[fx-148,fy-21,ft+7],[fx-144,fy-36,ft+8]],m.rubber,.4);
 const bufferOut=[fx-99,fy-41,ft+11];
 print(root,'HV → FE → TIA     X: DIFF /100     U: Rt I',[fw-20,7],[fx,fy-fh/2+12,ft+2.2]);
 const poly=stage.mat('#b6e9ee',.05,.2);poly.transparent=true;poly.opacity=.12;poly.depthWrite=false;
 const cover=box(root,[124,83,1.6],[fx-68,fy+9,ft+39],poly);cover.castShadow=false;
 for(const dx of [-127,-9])for(const dy of [-29,47]){
  cylinder(root,1.6,32,[fx+dx,fy+dy,ft+22],m.metal);stage.bolt(root,[fx+dx,fy+dy,ft+40],1.7);
 }
 const out=onFace(L.source,terminal(source,[62,-103,3],red,'OUT'));
 const ret=onFace(L.source,terminal(source,[94,-103,3],m.black,'RET'));
 const xin=onFace(L.scope,terminal(scope,[-237,-182,3],blue,'X'));
 const iin=onFace(L.scope,terminal(scope,[-172,-182,3],amber,'U'));
 h.cable(root,[out,[out[0],out[1]-24,out[2]+17],[fx-fw/2-25,fy+75,ft+18],hv],red,2.1);
 h.cable(root,[ret,[ret[0]+18,ret[1]-38,ret[2]-5],[fx-fw/2-42,fy-67,17],[fx+fw/2+24,fy-80,17],gnd],m.rubber,1.9);
 h.cable(root,[xin,[xin[0]-20,xin[1]-30,xin[2]+16],[fx-188,fy+72,ft+22],[fx-172,fy-41,ft+16],bufferOut],blue,1.5);
 h.cable(root,[iin,[iin[0]+12,iin[1]-35,iin[2]+18],[fx+56,fy+88,ft+22],currentOut],amber,1.5);
 box(root,[211,82,2],[212,-224,2],m.black);

 let maxPenetration=0;
 function sync() {
  const values={amplitude:state.amplitudeV,frequency:state.frequencyHz,cursor:state.cursor,
   trimX:state.trimX,trimI:state.trimI,leakage:state.conductanceNS,qZero:state.qZeroUC};
  for(const a of knobs){
   h.spin(a.k,Math.PI/2-2*Math.PI*values[a.id]/C[a.id].pitch);
   maxPenetration=Math.max(maxPenetration,a.stationaryTop-(a.k.position.z-3.5));
  }
  for(let i=0;i<envelopes.length;i++)for(let j=0;j<i;j++){
   const a=envelopes[i],b=envelopes[j];if(a.face===b.face)maxPenetration=Math.max(maxPenetration,a.radius+b.radius-Math.hypot(a.x-b.x,a.y-b.y));
  }
  lamp.color.set(state.power?'#ed7947':'#443a2a');lamp.emissive.set(state.power?'#802205':'#000000');
  const r=readDisplay();for(const d of displays){d.draw(d.tex.canvas.getContext('2d'),r);d.tex.texture.needsUpdate=true;}
 }
 const render=stage.render;
 return {...stage,render(view){sync();render(view);},audit(){return {
  max_recorded_penetration:maxPenetration,
  scope:'mm; constrained knob travel, rotating envelopes against rings and adjacent controls. Fixed assembly joints excluded.',
  topology:'HV → FE → virtual-earth TIA → return; X=Vsample/100, U=2000 I; no reference capacitor',
  adcResolutionV:C.adcQuantumV,intervals:C.intervals,controls:[...stage.targets.keys()],variant:state.variant,
 };}};
}
