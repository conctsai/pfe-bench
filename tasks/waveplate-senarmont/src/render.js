import {createStage,THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {fixtures,parts,IDS,qpose,SOURCE,DETECTOR,OPTIC,nativeAngle,STOKES_CARD} from './geometry.js';
export const FRONT={horizontal:23,vertical:27,zoom:1.55,target:[-10,-28,82]};
export function makeWaveplateRenderer(canvas,s,world,options={}){
 const st=createStage(canvas,options),{root,materials:m,box,cylinder,ring,panel,texture,register}=st,h=hardware(st),objects={},rotors={},knobs={},angleTextures={};
 const stokes=s.task==='stokes';
 for(const f of fixtures(s.task)){if(f.hidden)continue;f.type==='box'?box(root,f.size,f.pos,m[f.material]):cylinder(root,f.r,f.length,f.pos,m[f.material],f.axis??'z');}
 const red=new THREE.MeshBasicMaterial({color:'#e83d35'}),glass=new THREE.MeshStandardMaterial({color:'#c7d9e0',transparent:true,opacity:.30,roughness:.16,metalness:.1,side:THREE.DoubleSide});
 cylinder(root,5,.05,[SOURCE.point[0],0,109],red,'x');const spot=cylinder(root,2.5,.05,DETECTOR.point,red.clone(),'x');spot.position.x-=.05;
 h.print(root,'635 nm',[37,8],[-300,-25.1,116],'#e3edf1','y');h.print(root,stokes?'POLARIZED OUTPUT':'COLLIMATED',[62,6],[-300,-25.1,100],'#e3edf1','y');h.print(root,'SENSOR',[41,7],[290,-30.1,116],'#e1e8e9','y');
 for(const id of IDS){const group=new THREE.Group();root.add(group);objects[id]=group;register(id,group,['pick']);
  for(const f of parts(id,s.instrument)){if(f.hidden)continue;f.type==='box'?box(group,f.size,f.pos,m[f.material]):cylinder(group,f.r,f.length,f.pos,m[f.material],f.axis??'z');}
  for(const x of [-21,21])for(const y of [-23,23])st.bolt(group,[x,y,5.6],2.2);
  ring(group,31,37,9,OPTIC.center,m.black,'x');ring(group,34.5,37,.5,[4.75,0,104],m.metal,'x');
  const rotor=new THREE.Group();rotor.position.set(...OPTIC.center);group.add(rotor);rotors[id]=rotor;
  const certified=stokes&&id==='waveplate';
  ring(rotor,24,30.3,7,[0,0,0],certified&&s.instrument.mount==='worm'?m.black:m.metal,'x');
  cylinder(rotor,24,certified?1.2:1.8,[0,0,0],id==='waveplate'?glass:new THREE.MeshStandardMaterial({color:'#4a6070',transparent:true,opacity:.62,roughness:.25}),'x');
  if(certified){
   for(const sign of [-1,1])ring(rotor,24,24.9,.5,[sign*.84,0,0],m.black,'x');
   for(let k=0;k<36;k++){
    const a=k*Math.PI/18,r=29.65;
    const mark=box(rotor,[.16,1.1,.42],[3.56,r*Math.cos(a),r*Math.sin(a)],m.ink);
    mark.rotation.x=a;
   }
  }
  const index=cylinder(rotor,1.8,.08,[3.56,27.2,0],m.ink,'x');box(rotor,[.08,5.2,.35],[3.56,27.4,0],m.ink);if(!stokes||s.instrument.mount==='direct')rotor.userData.control=id+':angle';
  if(stokes&&id!=='polarizer'){
   const accent=new THREE.MeshStandardMaterial({color:id==='waveplate'?'#cfa762':'#82bfc4',roughness:.34,metalness:.45});
   const axis=new THREE.Group();axis.rotation.x=-s.offsets[id]*Math.PI/180;rotor.add(axis);
   for(const sign of [-1,1])box(axis,[.3,2.8,1.05],[3.65,sign*26,0],accent);
  }
  const scale=texture(1200,1200,c=>{c.clearRect(0,0,1200,1200);c.strokeStyle='#e1e9ed';c.fillStyle='#e1e9ed';c.textAlign='center';c.textBaseline='middle';for(let d=0;d<360;d++){const a=-d*Math.PI/180,inner=d%10===0?539:d%5===0?551:560;c.lineWidth=d%10===0?3:1.3;c.beginPath();c.moveTo(600+inner*Math.cos(a),600-inner*Math.sin(a));c.lineTo(600+572*Math.cos(a),600-572*Math.sin(a));c.stroke();if(d%30===0){c.font='31px sans-serif';c.fillText(String(d),600+516*Math.cos(a),600-516*Math.sin(a));}}});
  const plate=panel(group,[74,74],[4.86,0,104],scale,'x');if(plate){plate.material.transparent=true;plate.material.alphaTest=.01;plate.userData.ignoreRay=true;}
  if(s.instrument.mount==='worm'){const knob=st.knob(group,[0,-61,104],7,'y');register(id+':angle',knob,['turn']);knobs[id]=knob;angleTextures[id]=texture(500,180,()=>{});panel(group,[41,14],[0,-33.6,25],angleTextures[id],'y');h.print(group,'10 deg / turn',[48,5],[0,-32.1,10],undefined,'y');}
  else register(id+':angle',index,['turn']);
  h.print(group,id==='waveplate'?(stokes?'Q':'X'):id==='polarizer'?'P':'A',[18,9],[0,-32.1,0],'#e5edf1','y');
 }
 if(stokes){
  const [x,,z]=STOKES_CARD.pos, y=STOKES_CARD.faceY;
  const cert=world.certificate();
  const sheet=texture(1536,410,c=>{
   c.fillStyle='#f3eedc';c.fillRect(0,0,1536,410);
   c.fillStyle='#253745';c.font='600 44px sans-serif';c.fillText('OPTIC CALIBRATION',64,69);
   c.font='39px monospace';
   c.fillText(`A  θ₀ ${cert.analyzerZero.toFixed(2)}°     ER ${cert.extinction}:1`,64,160);
   c.fillText(`Q  θ₀ ${cert.plateZero.toFixed(2)}°     δ ${cert.retardance.toFixed(2)}°`,64,247);
   c.font='34px sans-serif';
   c.fillText('θ₀: axis parallel to +Y',64,338);
  });
  panel(root,[178,46],[x,y,z],sheet,'y');
  for(const dx of [-84,84])for(const dz of [-19,19])st.bolt(root,[x+dx,y-.15,z+dz],1.45,'y');
 }
 const meter=texture(1200,650,()=>{});if(s.instrument.meter==='digital'){box(root,[138,3,47],[207,-180,64],m.black);panel(root,[132,41],[207,-181.6,64],meter,'y');}else{box(root,[138,3,62],[207,-180,62],m.black);panel(root,[132,56],[207,-181.6,62],meter,'y');}
 if(!stokes)h.print(root,'OPTICAL POWER / mW',[143,6],[207,-179.2,87],undefined,'y');
 else if(s.instrument.meter==='digital')h.print(root,'OPTICAL POWER / mW',[105,3.8],[207,-179.2,90.5],undefined,'y');
 const buttons={};for(const [id,x]of [['range',213],['power',256]]){const g=new THREE.Group();g.position.set(x,-181,22);root.add(g);box(g,[26,6,12],[0,0,0],m.black);register(id,g,['press']);const t=texture(400,150,()=>{});panel(g,[24,10],[0,-3.1,0],t,'y');buttons[id]=t;}
 const rangeLabel=texture(600,180,()=>{});panel(root,[50,14],[160,-179.2,22],rangeLabel,'y');h.cable(root,[[290,-30,93],[320,-65,15],[278,-95,12],[270,-133,8]],m.rubber,1.1);
 for(let x=-350;x<=350;x+=10){box(root,[.35,x%50===0?8:4,.1],[x,55,.08],m.ink);if(x%50===0)h.print(root,String(x),[18,5],[x,64,.12]);}
 function text(t,value){if(!t)return;const c=t.canvas.getContext('2d');c.fillStyle='#142b28';c.fillRect(0,0,c.canvas.width,c.canvas.height);c.fillStyle='#b4edb4';c.font='110px monospace';c.textAlign='center';c.textBaseline='middle';c.fillText(value,c.canvas.width/2,c.canvas.height/2,c.canvas.width-20);t.texture.needsUpdate=true;}
 function drawMeter(){if(s.instrument.meter==='digital'){text(meter,world.reading().power.toFixed(4));return;}if(!meter)return;const c=meter.canvas.getContext('2d');c.fillStyle='#eeeadd';c.fillRect(0,0,1200,650);c.strokeStyle='#25343d';c.fillStyle='#25343d';c.textAlign='center';c.textBaseline='middle';const x0=600,y0=610,r=510;for(let j=0;j<=200;j++){const a=(-65+j*130/200)*Math.PI/180,ri=j%20===0?r-48:j%5===0?r-29:r-16;c.lineWidth=j%20===0?3:1.4;c.beginPath();c.moveTo(x0+ri*Math.sin(a),y0-ri*Math.cos(a));c.lineTo(x0+r*Math.sin(a),y0-r*Math.cos(a));c.stroke();if(j%20===0){c.font='32px sans-serif';c.fillText((j/200*s.range).toFixed(s.range===.2?2:s.range===2||s.range===5?1:0),x0+(r-82)*Math.sin(a),y0-(r-82)*Math.cos(a));}}const a=(-65+130*Math.min(1,Math.max(0,s.indication/s.range)))*Math.PI/180;c.strokeStyle='#a63c25';c.lineWidth=4;c.beginPath();c.moveTo(x0,y0);c.lineTo(x0+(r-16)*Math.sin(a),y0-(r-16)*Math.cos(a));c.stroke();c.font='46px sans-serif';c.fillText('mW',600,410);if(s.indication>s.range){c.font='43px monospace';c.fillText('OVER',600,470);}meter.texture.needsUpdate=true;}
 function update(){for(const id of IDS){const p=s.poses[id];objects[id].position.set(p.x,p.y,p.z);objects[id].quaternion.copy(qpose(p));rotors[id].rotation.x=-s.angles[id]*Math.PI/180;if(knobs[id])h.spin(knobs[id],-s.drives[id]*2*Math.PI);text(angleTextures[id],nativeAngle(s,id).toFixed(2)+'°');}drawMeter();text(buttons.power,s.power?'ON':'OFF');text(buttons.range,'RANGE');text(rangeLabel,s.range+' mW');red.color.set(s.power?'#e83d35':'#311e23');spot.visible=s.power&&world.optical().power>s.background+1e-5;spot.material.color.setRGB(Math.max(.1,Math.min(1,(world.optical().power-s.background)/2)),.02,.01);}
 return {...st,inspection:{meter:[207,-181.7,62]},anglePoint:id=>objects[id].localToWorld(new THREE.Vector3(...(s.instrument.mount==='worm'?[0,-33.6,25]:[4.86,0,104]))).toArray(),render(v){update();st.render(v);}};
}
