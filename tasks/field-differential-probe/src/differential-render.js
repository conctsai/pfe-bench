import {createStage,THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,FIXTURES} from './geometry.js';
import {D,TWIN_PARTS,CARRIER_PARTS,STAGE_CONTROLS} from './differential-geometry.js';

export function makeDifferentialRenderer(canvas,s,renderSize=[2560,1440],measurement){
 const stage=createStage(canvas,{renderSize}),{root,materials:m,box,cylinder,mesh,texture,panel,register}=stage,h=hardware(stage);
 m.wood=stage.mat('#72583e',0,.8);m.sheet=stage.mat('#30483e',0,.85);
 m.green=stage.mat('#244953',.3,.45);m.brass=stage.mat('#bd9951',.8,.34);
 m.red=stage.mat('#b63a30',.1,.6);const cream=stage.mat('#e4dfcb',.1,.75);
 for(const f of FIXTURES){if(['board','meter','source'].includes(f.id))h.housing(root,f.size,f.position,m[f.material],6);else box(root,f.size,f.position,m[f.material]);}
 const grid=texture(2160,1680,c=>{
  c.fillStyle='#30483e';c.fillRect(0,0,2160,1680);
  for(let x=-180;x<=180;x++){const px=(x+180)*6;c.strokeStyle=x%10===0?'#7c9486':'#435d50';c.lineWidth=x%10===0?1.8:.65;c.beginPath();c.moveTo(px,0);c.lineTo(px,1680);c.stroke();}
  for(let y=-140;y<=140;y++){const py=(140-y)*6;c.strokeStyle=y%10===0?'#7c9486':'#435d50';c.lineWidth=y%10===0?1.8:.65;c.beginPath();c.moveTo(0,py);c.lineTo(2160,py);c.stroke();}
  c.strokeStyle='#d8e0cd';c.lineWidth=3;c.beginPath();c.moveTo(0,840);c.lineTo(2130,840);c.lineTo(2110,826);c.moveTo(2130,840);c.lineTo(2110,854);c.moveTo(1080,1680);c.lineTo(1080,24);c.lineTo(1067,45);c.moveTo(1080,24);c.lineTo(1093,45);c.stroke();
  c.fillStyle='#e5eadb';c.textAlign='center';c.textBaseline='middle';c.font='29px sans-serif';
  for(let x=-160;x<=160;x+=20)c.fillText(x,(x+180)*6,1640);
  for(let y=-120;y<=120;y+=20)c.fillText(y,48,(140-y)*6);
  c.font='36px sans-serif';c.fillText('x / mm',2040,796);c.fillText('y / mm',1175,56);
  const px=(s.point[0]+180)*6,py=(140-s.point[1])*6;c.strokeStyle='#ffe36f';c.lineWidth=4;
  c.beginPath();c.arc(px,py,12,0,2*Math.PI);c.moveTo(px-27,py);c.lineTo(px+27,py);c.moveTo(px,py-27);c.lineTo(px,py+27);c.stroke();
  c.fillStyle='#ffe36f';c.font='46px sans-serif';c.fillText('P',px+43,py-35);
 });
 const gp=panel(root,[G.width,G.height],[G.center[0],0,G.surface],grid);
 if(gp){gp.material.polygonOffset=true;gp.material.polygonOffsetFactor=-1;gp.material.polygonOffsetUnits=-1;}
 h.print(root,`P = (${s.point[0]}, ${s.point[1]}) mm    U_AB = +${s.targetVoltage.toFixed(3)} V`,[302,11],[-180,154,24.3]);
 for(const x of [-375,15])for(const y of [-152,152]){box(root,[16,12,2],[x,y,25],m.black);stage.bolt(root,[x,y,26.5],2);}
 const posts=[];
 for(let i=0;i<s.electrodes.length;i++){
  const e=s.electrodes[i],p=[G.center[0]+e.x,e.y,G.surface+8];
  if(e.kind==='disk')cylinder(root,e.radius,16,p,m.brass);else box(root,[e.width,e.height,16],p,m.brass);
  posts.push(h.terminal(root,[p[0],p[1],G.surface+17],i?m.blue:m.red));
  h.print(root,i?'B':'A',[10,10],[p[0]+4,p[1]-10,G.surface+16.2]);
 }
 // Independently floating meter inputs: there is deliberately NO B-to-COM wire.
 const a=h.terminal(root,[125,211,51],m.red),b=h.terminal(root,[285,211,51],m.blue);
 const minus=h.terminal(root,[125,0,63],m.blue),plus=h.terminal(root,[285,0,63],m.red);
 h.cable(root,[a,[95,266,43],[-372,221,47],posts[0]],m.red,1.6);
 h.cable(root,[b,[360,257,35],[36,206,23],posts[1]],m.blue,1.6);
 box(root,[204,122,2],[205,161,49],m.metal);
 h.print(root,'A',[12,9],[125,195,50.3]);h.print(root,'B',[12,9],[285,195,50.3]);
 h.print(root,'−',[14,10],[125,-16,63.2],'#dce5df');h.print(root,'+',[14,10],[285,-16,63.2],'#dce5df');
 h.print(root,'FLOATING  •  >10 GΩ',[106,9],[205,3,65],'#dce5df');
 const sourceLCD=texture(640,180,()=>{});panel(root,[150,42],[205,183,50.3],sourceLCD);
 const supply=h.dialKnob(root,[205,114,55],18);register('source:voltage',supply,['turn']);
 cylinder(root,3,8,[205,114,49],m.steel);
 const buttons={};
 function button(id,pos,label){
  const g=new THREE.Group();g.position.set(...pos);root.add(g);cylinder(g,8,2,[0,0,-2],m.metal);cylinder(g,6,5,[0,0,0],m.black);
  register(id,g,['press']);h.print(root,label,[43,10],[pos[0],pos[1]-20,pos[2]-3]);buttons[id]=g;
 }
 button('source:power',[125,121,53],'POWER');button('source:reverse',[285,121,53],'A ↔ B');
 button('meter:power',[135,-147,67],'POWER');button('meter:short',[275,-147,67],'SHORT');
 const zero=h.dialKnob(root,[205,-147,67],11);register('meter:zero',zero,['turn']);cylinder(root,2,8,[205,-147,62],m.steel);
 
 box(root,[194,116,7],[205,-55,65.5],m.black);
 const lcd=texture(930,540,()=>{});panel(root,[186,108],[205,-55,69.05],lcd);
 for(const x of [-95,95])box(root,[4,116,3],[205+x,-55,67.5],m.black);
 const glass=stage.mat('#d7e5dc',0,.15);glass.transparent=true;glass.opacity=.025;glass.depthWrite=false;
 box(root,[186,108,.3],[205,-55,69.24],glass);
 const led=stage.mat('#853329');cylinder(root,2.8,1,[205,16,64],led);
 // A real cantilevered XY slide carries the hollow rotary fork. Its centre
 // aperture leaves the native paper cross visible; only the two gold balls conduct.
 for(const x of [-402,42]){
  box(root,[14,18,150],[x,-178,67],m.black);box(root,[28,30,4],[x,-178,-6],m.metal);
  stage.bolt(root,[x,-178,143],3);
 }
 box(root,[458,12,12],[-180,-178,148],m.steel);
 for(const x of [-277,13])box(root,[8,18,18],[x,-178,148],m.black);
 const xslide=new THREE.Group();root.add(xslide);
 box(xslide,[32,24,16],[48,-178,148],m.green);
 for(const x of [40,56]){
  box(xslide,[6,322,8],[x,-35,151],m.steel);
  for(const y of [-122,122])box(xslide,[7,8,14],[x,y,153],m.black);
 }
 const yslide=new THREE.Group();xslide.add(yslide);
 for(const x of [38,58]){
  box(yslide,[6,26,18],[x,0,151],m.green);
  box(yslide,[5,12,132],[x,0,158],m.metal);
 }
 box(yslide,[26,14,7],[48,0,224],m.green);h.print(yslide,'Z',[12,7],[48,-7.1,218],'#eceadc','y');
 const head=new THREE.Group(),rotor=new THREE.Group();root.add(head);head.add(rotor);register('probe',head,['pick']);
 function part(parent,p){
  if(p.type==='ball')return mesh(parent,new THREE.SphereGeometry(p.radius,24,16),m[p.material],p.position);
  if(p.type==='cylinder')return cylinder(parent,p.radius,p.length,p.position,m[p.material]);
  const b=box(parent,p.size,p.position,m[p.material]);b.rotation.z=p.angle??0;return b;
 }
 for(const p of TWIN_PARTS)part(rotor,p);for(const p of CARRIER_PARTS)part(head,p);
 h.print(rotor,'−',[4,4],[-10,-2.41,28],'#ffffff','y');h.print(rotor,'+',[4,4],[10,-2.41,28],'#ffffff','y');
 h.print(rotor,'s = 20.00 mm',[38,5],[0,-15,32.1]);
 // Hollow bearing has an engraved protractor and a moving index, not an E scale.
 for(let deg=-180;deg<180;deg+=10){const a=deg*Math.PI/180,r=31.7;
  const tick=box(head,[deg%30===0?3:1.8,.35,.12],[r*Math.cos(a),r*Math.sin(a),37.07],cream);tick.rotation.z=a;
 }
 h.print(head,'0°',[6,5],[32,0,37.2],'#f1ecd9');h.print(head,'90°',[9,5],[0,32,37.2],'#f1ecd9');
 const index=box(rotor,[7,.6,.2],[26,0,37.3],m.red);
 // Four encoder knobs set servo positions. Readouts always show actual motion.
 h.housing(root,[360,70,44],[-180,-225,20],m.green,5);
 box(root,[352,64,.6],[-180,-225,42.15],cream);
 const knobs={},axisLCD={};
 for(const [i,f]of STAGE_CONTROLS.entries()){
  const k=h.dialKnob(root,f.position,f.radius);register(f.id,k,['turn']);knobs[f.axis]=k;
  h.print(root,['X / mm','Y / mm','h / mm','θ / °'][i],[69,8],[f.position[0],-200,42.6]);
  const tex=texture(480,120,()=>{});axisLCD[f.axis]=tex;
  box(root,[70,17,1],[f.position[0],-214,42.8],m.black);panel(root,[68,15],[f.position[0],-214,43.4],tex);
  
 }
 const leads=[minus,plus].map((port,i)=>{const l=new THREE.Mesh(new THREE.BufferGeometry(),i?m.red:m.blue);root.add(l);return l;});
 let oldStage='';
 function update(){
  const p=s.stage,datum=G.surface+p.z,x=G.center[0]+p.x;
  xslide.position.x=x;yslide.position.y=p.y;head.position.set(x,p.y,datum);rotor.rotation.z=p.angle*Math.PI/180;
  const key=JSON.stringify(p);
  if(key!==oldStage){
   oldStage=key;head.updateWorldMatrix(true,true);
   for(let i=0;i<2;i++){
    const end=new THREE.Vector3((i?1:-1)*D.spacing/2,0,31).applyMatrix4(rotor.matrixWorld),port=i?plus:minus;
    const path=[new THREE.Vector3(...port),new THREE.Vector3(i?348:95,48,126),new THREE.Vector3(x+80,p.y+60,Math.max(154,datum+78)),new THREE.Vector3(end.x,end.y+12,end.z+18),end];
    leads[i].geometry.dispose();leads[i].geometry=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path),64,.85,10,false);
   }
  }
  h.spin(supply,(225-s.voltage/12*270)*Math.PI/180);h.spin(zero,-s.zeroAdjust/.1*2*Math.PI);
  for(const [axis,k]of Object.entries(knobs))h.spin(k,-s.command[axis]/D.pitch[axis]*2*Math.PI);
  for(const [id,g]of Object.entries(buttons)){const on=id==='source:power'?s.power:id==='source:reverse'?s.reverse:id==='meter:power'?s.meterPower:s.shorted;g.children[1].position.z=on?-1:0;}
  const r=measurement();led.color.set(!r.power?'#26382f':r.shorted?'#d8a431':r.contact?'#4ad786':'#ad4d3a');
  if(lcd){
   const c=lcd.canvas.getContext('2d');c.fillStyle=r.power?'#d6e3bd':'#4e665c';c.fillRect(0,0,930,540);
   if(r.power){
    c.fillStyle='#22392b';c.textAlign='center';c.textBaseline='middle';c.font='32px sans-serif';c.fillText('V',465,60);
    c.font='112px monospace';c.fillText(r.status==='ok'?(r.text.startsWith('-')?'':'+')+r.text:r.text,465,241);
    c.font='48px sans-serif';c.fillText('V',465,341);c.font='27px sans-serif';
    c.fillText(r.status==='open'?'OPEN':'',465,434);
    c.font='24px sans-serif';c.fillText('V',465,493);
   }
   lcd.texture.needsUpdate=true;
  }
  if(sourceLCD){const c=sourceLCD.canvas.getContext('2d');c.fillStyle='#1c272d';c.fillRect(0,0,640,180);c.fillStyle=s.power?'#d3e4b6':'#62716b';c.font='65px monospace';c.textAlign='center';c.textBaseline='middle';c.fillText(r.sourceVoltage.toFixed(3)+' V',320,90);sourceLCD.texture.needsUpdate=true;}
  for(const [axis,tex]of Object.entries(axisLCD))if(tex){
   const c=tex.canvas.getContext('2d');c.fillStyle='#172b27';c.fillRect(0,0,480,120);c.fillStyle=s.blocked[axis]?'#e8c170':'#d6ebba';c.font='68px monospace';c.textAlign='center';c.textBaseline='middle';c.fillText(r.axes[axis].toFixed(axis==='angle'?1:2),240,61);tex.texture.needsUpdate=true;
  }
 }
 return {...stage,render(view){update();stage.render(view);}};
}
