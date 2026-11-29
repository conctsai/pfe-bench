import {createStage,THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {FIXTURES,CONTROLS} from './geometry.js';
import {COIL,RANGES,currentReading,sampleCurrentReading,meterReading} from './physics.js';
import {makeWindingSelector} from '../hall-gradient/render.js';
export const FRONT={horizontal:20,vertical:36,zoom:1.4,target:[120,-15,110]};
export function makeHallRenderer(canvas,s,renderSize,contextRenderSize){
 // Accept an optional world context while preserving the native size-array form.
 if(renderSize?.state===s&&typeof renderSize.turn==='function')renderSize=contextRenderSize;
 const st=createStage(canvas,{renderSize}),{root,materials:m,box,cylinder,ring,texture,panel,register}=st,h=hardware(st);
 st.scene.traverse(o=>{if(o.isDirectionalLight&&o.castShadow){o.target.position.set(0,0,100);Object.assign(o.shadow.camera,{left:-450,right:450,top:400,bottom:-400});o.shadow.normalBias=.08;}});
 const copper=new THREE.MeshStandardMaterial({color:'#a95b2f',metalness:.65,roughness:.38}),ceramic=new THREE.MeshStandardMaterial({color:'#c5c5b9',roughness:.74}),pcb=new THREE.MeshStandardMaterial({color:'#28634c',roughness:.55}),chip=new THREE.MeshStandardMaterial({color:'#536777',metalness:.65,roughness:.24}),red=new THREE.MeshStandardMaterial({color:'#a33f3a',roughness:.5});
 for(const f of FIXTURES)box(root,f.size,f.pos,m[f.material]);
 for(const z of [115,205]){
  ring(root,COIL.inner,COIL.outer,COIL.depth,[0,0,z],copper,'z');
  for(const dz of [-8,8])ring(root,80.5,101,2,[0,0,z+dz],m.black,'z');
  // Visible winding filaments follow the homogeneous winding volume boundary.
  const bands=s.gradient?18:Math.round(COIL.depth/Math.sqrt((COIL.outer-COIL.inner)*COIL.depth/s.turns)),pitch=COIL.depth/bands;for(let i=0;i<bands;i++)ring(root,98,98.2,pitch*.72,[0,0,z-7+(i+.5)*pitch],copper,'z');
  for(const x of [-100,100]){box(root,[18,18,10],[x,99,z],m.black);st.bolt(root,[x,99,z+5.6],3);}
 }
 for(const f of FIXTURES.filter(f=>f.id==='console'||f.id==='coilfoot'))for(const dx of [-f.size[0]/2+9,f.size[0]/2-9])for(const dy of [-f.size[1]/2+9,f.size[1]/2-9])st.bolt(root,[f.pos[0]+dx,f.pos[1]+dy,f.pos[2]+f.size[2]/2+.5],2.1);
 const carriage=new THREE.Group();root.add(carriage);box(carriage,[88,110,12],[0,0,18.001],m.blue);register('carriage',carriage,['pick']);
 for(const x of [-38,38])for(const y of [-48,48])st.bolt(carriage,[x,y,24.6],2);
 const slide=new THREE.Group();carriage.add(slide);box(slide,[72,52,10],[0,0,29.002],m.steel);
 for(const x of [-32,32])box(carriage,[4,105,2],[x,0,25.05],m.black);
 const heads=[],shafts=[];
 for(const [i,x]of [-20,20].entries()){
  for(const dx of [-4.1,4.1])box(slide,[1.8,10,66],[x+dx,23,67],m.metal);
  for(const dy of [-4.1,4.1])box(slide,[6.4,1.8,66],[x,23+dy,67],m.metal);
  const g=new THREE.Group();slide.add(g);heads.push(g);
  box(g,[6,6,105],[x,23,-52.5],m.steel);box(g,[24,5,5],[x,23,-2.5],m.black);
  for(const d of [-1,1]){box(g,[2,22,5],[x+d*11,15,0],m.black);ring(g,2.05,4,2,[x+d*11,0,0],m.black,'x');cylinder(g,2,2,[x+d*9.5,0,0],m.steel,'x');}
  const rotor=new THREE.Group();rotor.position.x=x;g.add(rotor);shafts.push(rotor);
  box(rotor,[18,14,2.5],[0,0,-1.5],pcb);box(rotor,[8,6,s.thickness],[0,0,0],chip);
  for(const dx of [-4.5,4.5])box(rotor,[1,5,.1],[dx,0,.05],m.metal);
  for(const dy of [-3.5,3.5])box(rotor,[1.2,1,.1],[0,dy,.05],m.metal);
  h.print(rotor,i?'X':'R',[4,3],[6,4,.01],'#ecf1dd');
  const a=ring(g,10.5,13,1.1,[x+12.8,0,0],ceramic,'x');a.userData.ignoreRay=true;

 }
 // The 1600-pixel texture spans 180 mm: each numbered unit is one native mm.
 const xScale=texture(1600,180,c=>{c.fillStyle='#e7e6d9';c.fillRect(0,0,1600,180);c.strokeStyle='#1d3039';c.fillStyle='#1d3039';c.textAlign='center';for(let n=-80;n<=80;n++){const x=800+n*1600/180;c.beginPath();c.moveTo(x,15);c.lineTo(x,n%10===0?95:n%5===0?75:48);c.stroke();if(n%10===0){c.font='38px sans-serif';c.fillText(n,x,145);}}});panel(root,[180,20],[0,-61,12.15],xScale);box(carriage,[.35,7,.4],[0,-57,24.25],red);
 const nativeScale=texture(1000,230,()=>{});panel(root,[160,30],[0,-93.15,73],nativeScale,'y');
 const label=texture(1400,230,c=>{c.fillStyle='#e9e5d5';c.fillRect(0,0,1400,230);c.fillStyle='#273c48';c.textAlign='center';c.font='44px sans-serif';if(s.gradient){
  c.fillText('AXIS X = Y = 0 mm  ·  Iₘ = +1.500 A',700,62);
  c.fillText('R: K = '+s.referenceK.toFixed(1)+' V/(A·T)',700,133);
  c.font='33px sans-serif';c.fillText('R offset: −20.0 mm    θ = 0°',700,201);
 }else{
  c.fillText('P: (0, 0, 160) mm  ·  |Iₘ| = 1.500 A',700,62);
  c.fillText('R: K = '+s.referenceK.toFixed(1)+' V/(A·T), 20°C  ·  X: t = '+s.thickness.toFixed(3)+' mm',700,133);
  c.font='33px sans-serif';c.fillText('R       X',700,201);
 }});box(root,[240,40,.8],[-180,-155,.4],m.metal);panel(root,[240,40],[-180,-155,.81],label);
 const controlMeshes={};for(const [id,c]of Object.entries(CONTROLS)){const k=st.knob(root,c.p,8,'y');controlMeshes[id]=k;register(id,k,[c.type]);h.print(root,c.label,[22,9],[c.p[0],c.p[1]+3.8,['lateral','height','angle'].includes(id)?20:c.p[2]+17],'#e0e5df','y');}
 const vtex=texture(900,460,()=>{}),itex=texture(650,370,()=>{});panel(root,[174,72],[312,-197.65,100],vtex,'y');panel(root,[80,69],[169,-197.65,100],itex,'y');
 const arrow=box(root,[55,.5,.5],[312,-198.3,73],red),pivot=cylinder(root,2,1,[312,-198.3,66],m.black,'y');arrow.visible=pivot.visible=s.instrument.meter==='analog';
 const statusTex=texture(1300,130,()=>{});panel(root,[266,11],[260,-197.7,142],statusTex,'y');
 // External cables are rendered as fixed leads; they carry no hidden labels.
 for(const x of [-120,120])h.cable(root,[[260+x,-90,130],[x,60,30],[x,110,115],[Math.sign(x)*98,18,115]],x>0?red:m.rubber,1.8);
 for(const dx of [-20,20])h.cable(root,[[dx,-95,20],[dx,45,18],[dx,40,80],[dx,23,105]],m.rubber,1.1);
 const updateSelector=s.gradient?makeWindingSelector(st,h,s):null;
 let last='';
 function update(){updateSelector?.();carriage.position.x=s.x;slide.position.y=s.y;for(let i=0;i<2;i++){heads[i].position.z=s.z;shafts[i].rotation.x=s.angle*Math.PI/180;}
  for(const [id,k]of Object.entries(controlMeshes)){let a=0;if(id==='coil')a=s.coilCurrent/.5*2*Math.PI;if(id==='sample')a=s.sampleCurrent/2*2*Math.PI;if(id==='angle')a=s.angle/30*2*Math.PI;if(id==='height')a=(s.z-160)/4*2*Math.PI;if(id==='lateral')a=s.y/4*2*Math.PI;if(['power','coilReverse','sampleReverse'].includes(id))a=s[id]?Math.PI/2:0;if(id==='select')a=s.selected==='X'?Math.PI/2:0;if(id==='range')a=s.rangePosition*Math.PI/2;h.spin(k,CONTROLS[id].type==='turn'?-a:a);}
  const key=[s.x,s.y,s.z,s.angle,s.indication.toFixed(5),s.coilActual.toFixed(5),s.sampleCurrent,s.selected,s.range,s.power,s.coilReverse,s.sampleReverse,s.gradient?.upperActual.toFixed(5)].join();if(key===last)return;last=key;
  if(nativeScale){const c=nativeScale.canvas.getContext('2d');c.fillStyle='#e5e4d8';c.fillRect(0,0,1000,230);c.fillStyle='#223943';c.font='58px monospace';c.textAlign='center';c.fillText('X '+s.x.toFixed(1)+'  Y '+s.y.toFixed(1)+' mm',500,85);c.fillText('Z '+s.z.toFixed(1)+' mm  θ '+s.angle.toFixed(1)+'°',500,177);nativeScale.texture.needsUpdate=true;}
  if(statusTex){const c=statusTex.canvas.getContext('2d');c.fillStyle='#253847';c.fillRect(0,0,1300,130);c.fillStyle='#d9dfcf';c.font='70px sans-serif';c.textAlign='center';c.fillText((s.selected==='R'?'R':'X')+'     ±'+RANGES[s.range]+' mV',650,90);statusTex.texture.needsUpdate=true;}
  if(itex&&s.gradient){
   const c=itex.canvas.getContext('2d');
   c.fillStyle='#bbc9b0';c.fillRect(0,0,650,370);
   if(s.power){
    c.fillStyle='#21362e';c.font='69px monospace';c.textAlign='left';
    const signed=(v,n)=>(v<0?'−':'+')+Math.abs(v).toFixed(n);
    const currents=[['L',signed(s.coilActual,3),'A'],['U',signed(s.gradient.upperActual,3),'A'],
     ['I',signed(s.sampleCurrent*(s.sampleReverse?-1:1),3),'mA']];
    currents.forEach(([tag,value,unit],i)=>{
     const y=95+i*111;c.fillText(tag,36,y);c.fillText(value,124,y);
     c.save();c.font='55px sans-serif';c.fillText(unit,505,y);c.restore();
    });
   }
   itex.texture.needsUpdate=true;
  }else if(itex){const c=itex.canvas.getContext('2d');c.fillStyle='#bbc9b0';c.fillRect(0,0,650,370);if(s.power){c.fillStyle='#21362e';c.textAlign='right';c.font='78px monospace';c.fillText((s.coilReverse?'−':'+')+currentReading(s).toFixed(3),485,122);c.fillText((s.sampleReverse?'−':'+')+sampleCurrentReading(s).toFixed(3),485,287);c.font='60px sans-serif';c.fillText('A',621,122);c.fillText('mA',628,287);}itex.texture.needsUpdate=true;}
  if(vtex){const c=vtex.canvas.getContext('2d');c.fillStyle=s.instrument.meter==='digital'?'#b1c3aa':'#eeeade';c.fillRect(0,0,900,460);c.fillStyle='#24382e';c.strokeStyle='#24382e';c.textAlign='center';c.textBaseline='middle';if(s.instrument.meter==='digital'){if(s.power){c.font='142px monospace';const r=meterReading(s);c.fillText(r===null?'OL':r.toFixed(3),450,185);c.font='58px sans-serif';c.fillText('mV',450,355);}}else{for(let i=0;i<=100;i++){const a=(-150+i*1.2)*Math.PI/180,r=i%10===0?320:i%5===0?333:342;c.lineWidth=i%10===0?2:1;c.beginPath();c.moveTo(450+r*Math.cos(a),423+r*Math.sin(a));c.lineTo(450+354*Math.cos(a),423+354*Math.sin(a));c.stroke();if(i%10===0){c.font='29px sans-serif';c.fillText(-100+2*i,450+390*Math.cos(a),423+390*Math.sin(a));}}c.font='44px sans-serif';c.fillText('mV × '+(RANGES[s.range]/100),450,352);}vtex.texture.needsUpdate=true;}
  const a=(-90+Math.max(-1.03,Math.min(1.03,s.indication/RANGES[s.range]))*60)*Math.PI/180,dx=354*Math.cos(a)*174/900,dz=-354*Math.sin(a)*72/460;arrow.scale.x=Math.hypot(dx,dz)/55;arrow.position.set(312+dx/2,-198.4,69.7913+dz/2);arrow.rotation.y=-Math.atan2(dz,dx);pivot.position.z=69.7913;
 }
 return {...st,render(view){update();st.render(view);}};
}
