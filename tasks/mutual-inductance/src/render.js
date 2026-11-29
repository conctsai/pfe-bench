import {createStage,THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {buildFixture} from './fixture.js';
import {DISPLAY,SOURCE_DISPLAY,CABLE_TERMINALS} from './geometry.js';

const COLOR={ch1:'#87edb2',ch2:'#ffdb7f'};

export function makeMutualRenderer(canvas,s,world,renderSize){
 const st=createStage(canvas,{renderSize}),{root,materials:m,box,cylinder,bolt,knob,texture,panel,register}=st,h=hardware(st);
 const analog=s.instrument.kind==='analog';
 const shell=new THREE.MeshStandardMaterial({color:analog?'#d7d3c3':'#c7d4d7',roughness:.55,metalness:.13});
 const source=new THREE.MeshStandardMaterial({color:'#426277',roughness:.56,metalness:.42});
 box(root,[650,470,24],[567,32,-12],m.bench);
 function caseBody(center,size,material){
  const [w,depth,height]=size;
  box(root,[w,depth,height],center,material);
  for(const dx of [-w/2+17,w/2-17])for(const dy of [-depth/2+17,depth/2-17]){
   cylinder(root,8,5,[center[0]+dx,center[1]+dy,center[2]-height/2-2.5],m.rubber);
   bolt(root,[center[0]+dx,center[1]+dy,center[2]+height/2+.7],1.9);
  }
 }
 box(root,[264,143,5],[476,-48,67.5],m.black);
 for(const x of [347,605])box(root,[8,86,65],[x,-20,32.5],m.black);
 caseBody([476,-48,141],[236,136,132],shell);
 caseBody([470,-57,34],[224,110,58],source);
 for(let i=0;i<17;i++){
  box(root,[2,74,.55],[449+i*5,-37,207.1],m.ink);
  box(root,[.55,2,50],[594.2,-36+i*3,139],m.ink);
 }

 box(root,[153,5,111],[443,-115.5,144],m.black);
 const screen=texture(1440,1120,()=>{});
 panel(root,[146,105],DISPLAY,screen,'y');

 const controls={},buttons={};
 function turn(id,x,y,z,label,radius=9,light=false){
  cylinder(root,3,5,[x,y+2,z],m.metal,'y');
  const k=knob(root,[x,y-1,z],radius,'y');
  register(id,k,['turn']);
  controls[id]=k;

 }
 function press(id,x,y,z,label){
  box(root,[23,3,12],[x,y+1,z],m.ink);
  const b=box(root,[19,4,8],[x,y-1,z],m.black);
  register(id,b,['press']);
  const tex=texture(200,80,()=>{});
  const labelMesh=panel(root,[18,7],[x,y-3.1,z],tex,'y');
  if(labelMesh)labelMesh.userData.ignoreRay=true;
  buttons[id]=tex;

 }
 turn('time',552,-117,178,'TIME');
 turn('ch1',532,-117,145,'CH 1',8);
 turn('ch2',570,-117,145,'CH 2',8);
 press('power',564,-117,105,'POWER');
 if(!analog)press('run',533,-117,105,'ACQUIRE');
 turn('frequency',527,-113,42,'FREQ',10,true);
 turn('amplitude',561,-113,42,'LEVEL',8,true);
 press('output',386,-113,32,'OUTPUT');
 const generator=texture(730,130,()=>{});
 box(root,[77,2,16],[457,-111.5,48],m.ink);
 panel(root,[73,13],[SOURCE_DISPLAY[0],-112.6,SOURCE_DISPLAY[2]],generator,'y');


 function bnc(x,y,z,material){
  cylinder(root,4.1,5,[x,y,z],m.metal,'y');
  cylinder(root,5.2,6,[x,y-4,z],m.metal,'y');
  cylinder(root,3.4,3,[x,y-8,z],material,'y');
 }
 bnc(519,-117,88,m.rubber);
 bnc(548,-117,88,m.blue);
 bnc(574,-112,17,m.rubber);
 box(root,[39,44,7],[610,-87,4],m.black);
 box(root,[24,12,14],[610,-87,14.5],m.white);
 h.print(root,`${s.shunt}.0 Ω`,[22,7],[610,-87,21.6]);
 for(const x of [595,625])cylinder(root,2.1,10,[x,-87,13],m.steel,'x');
 h.cable(root,[[519,-125,88],[518,-138,80],[531,-152,31],[572,-126,13],[595,-87,13]],m.rubber,1.55);
 h.cable(root,[[572,-126,13],[594,-127,10],[620,-104,10],[625,-87,13]],m.rubber,1.1);
 h.cable(root,[[548,-125,88],[554,-144,74],[567,-147,24],[606,-113,12],CABLE_TERMINALS.secondary[0]],m.blue,1.55);
 h.cable(root,[CABLE_TERMINALS.secondary[0],[640,-89,11],CABLE_TERMINALS.secondary[1]],m.blue,1.3);
 h.cable(root,[[574,-120,17],[579,-129,16],CABLE_TERMINALS.primary[0]],m.rubber,1.55);
 h.cable(root,[[574,-120,17],[576,-137,11],[587,-136,10],[595,-87,13]],m.rubber,1.3);
 const fixture=buildFixture(st,s.primary,s.secondary);
 // A conventional passive two-load box, on the same bench and wired to CH2.
 box(root,[64,48,40],[682,-146,20],m.black);
 const loadKnob=knob(root,[682,-171,24],9,'y');register('burden',loadKnob,['turn']);
 h.print(root,'10 Ω    33 Ω',[55,8],[682,-170.2,37],'#e9eadf','y');
 for(const x of [658,706]){cylinder(root,2.5,5,[x,-146,42],m.metal);bolt(root,[x,-146,44.7],1.3);}
 h.cable(root,[CABLE_TERMINALS.secondary[0],[654,-105,10],[658,-135,22],[658,-146,43]],m.blue,1.2);
 h.cable(root,[CABLE_TERMINALS.secondary[1],[710,-102,10],[706,-134,23],[706,-146,43]],m.rubber,1.2);

 function readout(tex,value,color){
  if(!tex)return;
  const c=tex.canvas.getContext('2d'),{width,height}=tex.canvas;
  c.fillStyle='#17252c';c.fillRect(0,0,width,height);
  c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';c.font=`bold ${height*.59}px monospace`;
  c.fillText(value,width/2,height/2,width-12);
  tex.texture.needsUpdate=true;
 }
 function draw(trace){
  if(!screen)return;
  const c=screen.canvas.getContext('2d'),w=screen.canvas.width,ht=screen.canvas.height,top=60,bottom=ht-64,dx=w/10,dy=(bottom-top)/8;
  c.fillStyle=analog?'#09251d':'#0e1c27';
  c.fillRect(0,0,w,ht);
  if(s.power){
   c.strokeStyle=analog?'#356257':'#315062';c.lineWidth=2;
   c.beginPath();
   for(let i=0;i<=10;i++){c.moveTo(i*dx,top);c.lineTo(i*dx,bottom);}
   for(let i=0;i<=8;i++){c.moveTo(0,top+i*dy);c.lineTo(w,top+i*dy);}
   c.stroke();
   c.strokeStyle='#78939a';c.lineWidth=3;c.beginPath();
   c.moveTo(0,top+4*dy);c.lineTo(w,top+4*dy);
   c.moveTo(5*dx,top);c.lineTo(5*dx,bottom);
   c.stroke();
   c.save();c.beginPath();c.rect(0,top,w,bottom-top);c.clip();
   for(const line of trace.lines){
    c.strokeStyle=COLOR[line.key];c.lineWidth=3.1;
    c.shadowColor=COLOR[line.key];c.shadowBlur=analog?6:0;
    c.beginPath();
    for(const [i,[x,y]] of line.points.entries()){
     const px=(x+5)*dx,py=top+(4-y)*dy;
     if(i)c.lineTo(px,py);else c.moveTo(px,py);
    }
    c.stroke();
   }
   c.restore();
   c.font='bold 31px monospace';
   c.fillStyle='#d8e7ea';
   c.fillText(`${trace.scale.time} ms/div`,20,40);
   c.textAlign='right';
   c.fillText(trace.triggered?(s.running?'TRIG':'STOP'):(s.running?'AUTO':'STOP'),w-20,40);
   c.textAlign='left';
   c.fillStyle=COLOR.ch1;
   c.fillText(`CH 1  ${trace.scale.ch1} V/div`,20,ht-22);
   c.fillStyle=COLOR.ch2;
   c.fillText(`CH 2  ${trace.scale.ch2} V/div`,w/2+26,ht-22);
  }
  screen.texture.needsUpdate=true;
 }
 let frameKey='',frame=null;
 function waveforms(){
  const key=[s.time,s.capture.window,s.knobs.time,s.knobs.ch1,s.knobs.ch2,s.power,s.running,s.segments.at(-1).mutual,s.output,s.burden].join('/');
  if(key!==frameKey){frameKey=key;frame=world.plotted();draw(frame);}
  return frame;
 }
 function render(view){
  fixture.sync(s.separation);h.spin(loadKnob,-s.loadPosition*Math.PI/2);
  for(const id of ['time','ch1','ch2'])h.spin(controls[id],-Math.round(s.knobs[id])*2*Math.PI/10);
  h.spin(controls.frequency,-s.frequency/250*2*Math.PI);
  h.spin(controls.amplitude,-s.amplitude/2*2*Math.PI);
  readout(generator,`${s.frequency.toFixed(1)} Hz`,'#b4edb7');
  readout(buttons.power,s.power?'ON':'OFF',s.power?'#9ee8a1':'#d8e2e5');
  readout(buttons.output,s.output?'ON':'OFF',s.output?'#f8c876':'#d8e2e5');
  if(!analog)readout(buttons.run,s.running?'RUN':'STOP','#d8e2e5');
  waveforms();
  st.render(view);
 }
 return {...st,render,waveforms,fixture};
}
