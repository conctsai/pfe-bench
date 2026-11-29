import {createStage,THREE,project} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {CART,GATE,FIXED,SUPPORT_X,trackPoint,hangerPoint,cartDrop,ropeGeometry} from './geometry.js';
import {timerReadings,levelReading,rad} from './physics.js';
import {makeLoadFixture} from '../airtrack-loads/render.js';
export const FRONT={horizontal:14,vertical:24,zoom:.9,target:[495,0,70]};
export function makeAirtrackRenderer(canvas,s,options={}){
 const stage=createStage(canvas,options),{root,materials:m,box,cylinder,mesh,texture,panel,register}=stage,h=hardware(stage);
 function ring(parent,inner,outer,length,pos,material,axis='z'){const o=stage.ring(parent,inner,outer,length,pos,material,axis==='y'?'z':axis);if(axis==='y')o.rotation.x=Math.PI/2;return o;}
 stage.scene.traverse(o=>{if(o.isDirectionalLight&&o.castShadow){o.target.position.set(500,0,100);Object.assign(o.shadow.camera,{left:-1000,right:1000,top:850,bottom:-850});o.shadow.normalBias=.1;}});
 const red=new THREE.MeshStandardMaterial({color:'#af443c',roughness:.45}),green=new THREE.MeshStandardMaterial({color:'#6dba43',roughness:.3}),brass=new THREE.MeshStandardMaterial({color:'#b89a4e',metalness:.8,roughness:.25});
 box(root,[1800,1500,20],[500,50,-620],m.bench);box(root,[1060,560,40],[460,20,80],m.bench);
 for(const x of [0,870])for(const y of [-210,230])box(root,[55,55,650],[x,y,-255],m.black);
 const track=new THREE.Group();root.add(track);track.position.set(500,0,235);
 const local=p=>[p[0]-500,p[1],p[2]-235];
 for(const f of FIXED)box(track,f.size,local(f.pos),m[f.material]);
 for(const y of [-35.1,35.1]){box(track,[960,.35,1],local([500,y,230]),m.black);box(track,[960,.35,1],local([500,y,240]),m.steel);}
 for(let x=25;x<=975;x+=10){const hole=cylinder(track,.7,.2,local([x,20,250.1]),m.ink);hole.castShadow=false;const hole2=cylinder(track,.7,.2,local([x,-20,250.1]),m.ink);hole2.castShadow=false;}
 const ruler=texture(2048,96,c=>{c.fillStyle='#e9e9dc';c.fillRect(0,0,2048,96);c.strokeStyle='#233541';c.fillStyle='#233541';c.textAlign='center';c.font='24px sans-serif';for(let mm=0;mm<=1000;mm+=5){const x=mm/1000*2048;c.beginPath();c.moveTo(x,0);c.lineTo(x,mm%50===0?44:mm%10===0?30:18);c.stroke();if(mm%50===0&&mm>0&&mm<1000)c.fillText(mm,x,76);}});panel(track,[1000,22],local([500,-35.25,237]),ruler,'y');
 for(const x of [30,960])for(const y of [-36,36])stage.bolt(track,local([x,y,282]),3);
 const supports=[];
 for(const x of SUPPORT_X){
  box(root,[110,180,10],[x,0,105],m.black);for(const y of [-65,65]){cylinder(root,12,8,[x,y,112],m.rubber);cylinder(root,6,15,[x,y,121],m.steel);}
  cylinder(root,19,45,[x,0,139],m.black);const post=cylinder(root,10,55,[x,0,186],m.steel),saddle=box(root,[80,100,8],[x,0,216],m.black);supports.push({x,post,saddle});
  for(const z of [127,131,135,139,143,147,151,155])ring(root,18.8,19.2,.8,[x,0,z],m.steel,'z');
 }
 const levelKnob=stage.knob(root,[920,-103,143],18,'y');register('level',levelKnob,['turn']);cylinder(root,4,91,[920,-51,143],m.steel,'y');
 const levelGroup=new THREE.Group();levelGroup.position.set(...local([160,-76,246]));track.add(levelGroup);box(levelGroup,[90,28,14],[0,0,0],m.black);
 const levelTex=texture(800,180,()=>{});panel(levelGroup,[84,22],[0,0,7.2],levelTex,'z');for(const x of [-39,39])stage.bolt(levelGroup,[x,0,8],2);
 const cart=new THREE.Group();track.add(cart);for(const f of CART)box(cart,f.size,[f.pos[0],f.pos[1],f.pos[2]-235],m[f.material]);
 const flag=box(cart,[s.flagWidth,2,30],[0,0,122],m.black);h.print(cart,`${s.flagWidth.toFixed(2)} mm`,[s.flagWidth*.92,7],[0,-1.1,124],'#edf1eb','y');
 for(const x of [-42,42])for(const y of [-25,25])stage.bolt(cart,[x,y,45],2.4);
 const hook=ring(cart,3,4.2,3,[54,0,65],m.steel,'y');register('cart',cart,['pick']);
 const gates=[],gateKnobs=[],leds=[];
 for(let i=0;i<2;i++){
  const g=new THREE.Group();track.add(g);for(const f of GATE)box(g,f.size,[f.pos[0],f.pos[1],f.pos[2]-235],m[f.material]);
  for(const y of [-40.9,40.9])cylinder(g,2,.2,[0,y,115],m.ink,'y');
  const led=cylinder(g,2.3,1,[0,-64.1,142],red,'y');leds.push(led);
  const k=stage.knob(g,[0,-75,37],10,'y');cylinder(g,3,18,[0,-65,37],m.steel,'y');register(`gate${i+1}:lock`,k,['turn']);gateKnobs.push(k);
  h.print(g,String(i+1),[12,12],[0,-64.2,156],'#e5edf0','y');
  for(const y of [-58,58])for(const z of [-27,165])stage.bolt(g,[0,y,z],2.4);
  box(g,[1,.6,22],[0,-35.7,2],red);register(`gate${i+1}`,g,['pick']);gates.push(g);
 }
 // Solid pulley, groove, axle and bracket. The string lies in the groove and
 // its hanging leg is vertical even when the complete rail is inclined.
 const pulley=new THREE.Group();track.add(pulley);pulley.position.set(...local([1000,0,280]));
 const wheel=new THREE.Group();pulley.add(wheel);ring(wheel,18.5,19.5,5,[0,0,0],m.black,'y');ring(wheel,18.5,21,.5,[0,-2.75,0],m.black,'y');ring(wheel,18.5,21,.5,[0,2.75,0],m.black,'y');cylinder(wheel,5,6,[0,0,0],m.black,'y');for(let i=0;i<4;i++){const a=i*Math.PI/2,spoke=box(wheel,[15,3,1.2],[11*Math.cos(a),0,11*Math.sin(a)],m.black);spoke.rotation.y=-a;}cylinder(pulley,3,23,[0,0,0],m.steel,'y');
 for(const y of [-12,12])box(track,[8,5,68],local([1000,y,250]),m.black);box(track,[62,33,6],local([979,0,216]),m.black);
 const wheelMark=box(wheel,[8,.2,.7],[14,-3.1,0],m.white);
 const hanger=new THREE.Group();root.add(hanger);
 const loading=s.ballast?makeLoadFixture(stage,h,track,hanger,s,local):null;
 if(!loading){const hangHeight=2.1+s.hangingMass*1000*.43;
 cylinder(hanger,18,hangHeight,[0,0,-5],brass);cylinder(hanger,2,32,[0,0,7],m.steel);ring(hanger,2,3,2,[0,0,24],m.steel,'y');cylinder(hanger,20,3,[0,0,-hangHeight/2-6.5],m.steel);
 h.print(hanger,(s.hangingMass*1000).toFixed(2)+' g',[31,8],[0,-18.1,-5],'#2c2516','y');}
 const ropeMaterial=new THREE.MeshStandardMaterial({color:'#45423b',roughness:.9}),rope=mesh(root,new THREE.BufferGeometry(),ropeMaterial);rope.userData.ignoreRay=true;rope.castShadow=false;
 const timerPos=[440,-210,155],timerW=s.instrument.timer==='dual'?244:205;
 box(root,[timerW,102,118],timerPos,m.black);for(const x of [-timerW/2+14,timerW/2-14])for(const y of [-35,35])cylinder(root,8,7,[timerPos[0]+x,timerPos[1]+y,92.5],m.rubber);
 const timerTex=texture(900,390,()=>{});panel(root,[timerW-24,85],[440,-261.2,166],timerTex,'y');
 const power=stage.knob(root,[440-timerW/2+29,-270,113],8,'y'),reset=stage.knob(root,[440+timerW/2-29,-270,113],8,'y');register('power',power,['press']);register('reset',reset,['press']);
 const selector=stage.knob(root,[440,-270,113],10,'y');register('selector',selector,['turn']);
 for(const dx of [-timerW/2+7,timerW/2-7])for(const z of [103,204])stage.bolt(root,[440+dx,-261.6,z],2,'y');
 const airBase=[70,-200,150];box(root,[105,100,100],airBase,m.blue);for(let i=0;i<8;i++)box(root,[55,.5,2],[70,-250.2,150+i*4],m.ink);const air=stage.knob(root,[70,-259,123],13,'y');register('air',air,['press']);
 const airLed=cylinder(root,3,1,[34,-250.8,123],red,'y');
 const hose=h.cable(root,[[100,-150,160],[150,-125,155],[70,-100,150],[2,-55,195],[0,0,235]],m.rubber,6);hose.userData.ignoreRay=true;hose.castShadow=false;
 const plate=texture(700,180,c=>{c.fillStyle='#e5e6dd';c.fillRect(0,0,700,180);c.fillStyle='#24333c';c.textAlign='center';c.font='32px sans-serif';if(loading){c.fillText(`J ${(s.pulleyEquivalent*.02**2).toExponential(5)} kg m²`,350,65);c.fillText('r 20.00 mm',350,135);}else{c.fillText('g = 9.80665 m/s²',350,60);c.fillText(`J / r² = ${(s.pulleyEquivalent*1000).toFixed(3)} g`,350,130);}});panel(root,[135,35],[746,-122,100.2],plate);
 const gateCables=[];for(let i=0;i<2;i++){const cable=mesh(root,new THREE.BufferGeometry(),m.rubber);cable.userData.ignoreRay=true;cable.castShadow=false;gateCables.push(cable);}
 let lastTimer='',lastLevel='',lastGeometry='';
 function update(){track.rotation.y=-rad(s.slope);cart.position.set(s.x-500,0,cartDrop(s));gates.forEach((g,i)=>g.position.x=s.gates[i]-500);gateKnobs.forEach((k,i)=>h.spin(k,-s.gateLocks[i]*2*Math.PI));h.spin(levelKnob,-s.levelTurns*2*Math.PI);h.spin(selector,-s.selector*Math.PI/2);h.spin(power,s.power?Math.PI/2:0);h.spin(air,s.air?Math.PI/2:0);airLed.material=s.air?green:red;
  supports.forEach(({x,post,saddle})=>{const p=trackPoint(s,[x,0,216]);saddle.position.set(...p);saddle.rotation.y=-rad(s.slope);const top=p[2]-4;post.scale.z=(top-160)/55;post.position.z=(top+160)/2;});
  const rg=ropeGeometry(s),hp=rg.hanger;hanger.position.set(...hp);loading?.update();wheel.rotation.y=-(ropeGeometry({...s,x:130}).path-rg.path)/20;
  const key=[s.x,s.slope,s.air,...s.gates].join();if(lastGeometry!==key){lastGeometry=key;const centre=rg.centre,points=[trackPoint(s,[s.x+55,0,300+cartDrop(s)])];for(let i=0;i<=24;i++){const a=rg.angle*(1-i/24);points.push([centre[0]+20*Math.cos(a),0,centre[2]+20*Math.sin(a)]);}points.push([hp[0],0,hp[2]+26]);const path=new THREE.CurvePath();for(let i=1;i<points.length;i++)path.add(new THREE.LineCurve3(new THREE.Vector3(...points[i-1]),new THREE.Vector3(...points[i])));rope.geometry.dispose();rope.geometry=new THREE.TubeGeometry(path,150,.6,7,false);
   gateCables.forEach((c,i)=>{const p=trackPoint(s,[s.gates[i],60,300]),curve=new THREE.CatmullRomCurve3([new THREE.Vector3(...p),new THREE.Vector3(s.gates[i],115,220),new THREE.Vector3(s.gates[i],135,125),new THREE.Vector3(440+i*25,-130,110),new THREE.Vector3(440+i*25,-158,155)]);c.geometry.dispose();c.geometry=new THREE.TubeGeometry(curve,64,1.8,8,false);});}
  leds.forEach((l,i)=>l.material=s.power&&Math.abs(s.x-s.gates[i])<s.flagWidth/2?green:red);
  const lr=levelReading(s);if(levelTex&&lastLevel!==lr){lastLevel=lr;const c=levelTex.canvas.getContext('2d');c.fillStyle='#9eb26c';c.fillRect(0,0,800,180);c.strokeStyle='#1f3827';c.lineWidth=4;for(const x of [300,500]){c.beginPath();c.moveTo(x,12);c.lineTo(x,168);c.stroke();}c.fillStyle='#eef1cc';c.beginPath();c.ellipse(400+lr*10,90,80,62,0,0,Math.PI*2);c.fill();c.stroke();levelTex.texture.needsUpdate=true;}
  const readings=timerReadings(s),tk=[s.power,s.selector,readings.t1,readings.t2,readings.T].join();if(timerTex&&tk!==lastTimer){lastTimer=tk;const c=timerTex.canvas.getContext('2d');c.fillStyle=s.instrument.timer==='dual'?'#b3c1ab':'#252a24';c.fillRect(0,0,900,390);c.fillStyle=s.instrument.timer==='dual'?'#18342d':'#d3df8c';c.textBaseline='middle';if(s.power){const format=v=>v===null?'------':(v*1000).toFixed(s.instrument.timer==='dual'?2:1);if(s.instrument.timer==='dual'){c.font='68px monospace';for(const [i,label]of ['t1','t2','T'].entries()){c.textAlign='left';c.fillText(label,30,70+116*i);c.textAlign='right';c.fillText(format(readings[label]),728,70+116*i);c.font='36px sans-serif';c.fillText('ms',866,70+116*i);c.font='68px monospace';}}
   else{const name=['t1','t2','T'][Math.round(s.selector)];c.textAlign='left';c.font='44px sans-serif';c.fillText(name,40,65);c.textAlign='right';c.font='116px monospace';c.fillText(format(readings[name]),850,205);c.font='42px sans-serif';c.fillText('ms',850,332);}}timerTex.texture.needsUpdate=true;}
 }
 return {...stage,render(view){update();stage.render(view);},controlPoint(id,view){return loading?.controlPoint(id,view)??stage.controlPoint(id,view);}};
}
