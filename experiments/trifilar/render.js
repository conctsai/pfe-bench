import {createStage,THREE,project} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {fixedParts,platformParts,clampParts,TIMER} from './geometry.js';
import {geometry} from './physics.js';
import {makeTimer} from './timer.js';
import {makeOffsetFixture} from '../trifilar-offset/fixture.js';
import {makeOffsetInstruments} from '../trifilar-offset/instruments.js';
export const FRONT={horizontal:13,vertical:18,zoom:.68,target:[-10,10,450]};
export function makeTrifilarRenderer(canvas,s,renderSize){
 const offset=s.task==='trifilar-offset';
 const stage=createStage(canvas,{renderSize}),{root,materials:m,mesh,box,cylinder,ring,panel:basePanel,texture,register}=stage,h=hardware(stage);
 const panel=(...args)=>{const o=basePanel(...args);if(o){o.material.polygonOffset=true;o.material.polygonOffsetFactor=-1;o.material.polygonOffsetUnits=-2;}return o;};
 stage.scene.traverse(o=>{if(o.isDirectionalLight&&o.castShadow){o.target.position.set(0,0,430);Object.assign(o.shadow.camera,{left:-700,right:700,top:950,bottom:-450});}});
 const brass=new THREE.MeshStandardMaterial({color:'#bda36d',metalness:.8,roughness:.3}),caseMat=s.instrument.case==='black'?m.black:brass,z0=900-s.height-8;
 for(const f of fixedParts(s)){if(f.type==='hull'||f.tag==='timer'||(offset&&['angular-stop','sample-tray'].includes(f.tag)))continue;if(f.type==='box')box(root,f.size,f.pos,m[f.material]);else cylinder(root,f.r,f.length,f.pos,m[f.material]);}
 const angleTex=texture(1024,1024,c=>{c.clearRect(0,0,1024,1024);c.translate(512,512);c.fillStyle='#ece7d7';c.beginPath();c.arc(0,0,510,0,Math.PI*2);c.arc(0,0,444,0,Math.PI*2,true);c.fill();c.fillStyle='#26343c';c.strokeStyle='#26343c';c.font='21px sans-serif';c.textAlign='center';c.textBaseline='middle';for(let i=0;i<360;i++){const a=-i*Math.PI/180,r=i%10===0?454:480;c.beginPath();c.moveTo(r*Math.cos(a),r*Math.sin(a));c.lineTo(507*Math.cos(a),507*Math.sin(a));c.stroke();if(i%10===0)c.fillText(i>180?i-360:i,469*Math.cos(a),469*Math.sin(a));}});
 const ap=panel(root,[298,298],[0,0,z0-6.95],angleTex);if(ap){ap.material.transparent=true;ap.material.alphaTest=.2;}ring(root,130,149,1,[0,0,z0-7.5],m.white,'z');
 const scale=texture(192,4096,c=>{c.fillStyle='#e6dfcd';c.fillRect(0,0,192,4096);c.fillStyle='#20313c';c.strokeStyle='#20313c';c.font='45px sans-serif';c.textBaseline='middle';for(let v=0;v<=940;v++){const y=4096-v/940*4096;c.beginPath();c.moveTo(192-(v%10===0?64:v%5===0?42:24),y);c.lineTo(192,y);c.stroke();if(v%20===0)c.fillText(v,4,Math.max(20,Math.min(4070,y)));}});panel(root,[26,940],[-180,-102.1,470],scale,'y');h.print(root,'mm',[24,12],[-180,-102.1,955],'#243440','y');
 const radial=(max,w)=>texture(2048,192,c=>{c.clearRect(0,0,2048,192);c.fillStyle='#d8dedc';c.fillRect(0,0,2048,192);c.fillStyle='#1c2b35';c.strokeStyle='#1c2b35';c.font='75px sans-serif';c.textAlign='center';for(let i=0;i<=max*2;i++){const v=i/2,x=v/max*2048;c.beginPath();c.moveTo(x,i%20===0?65:i%2===0?100:130);c.lineTo(x,190);c.stroke();if(i%20===0)c.fillText(v,Math.max(38,Math.min(1985,x)),59);}});
 panel(root,[90,8],[45,-8,914.005],radial(90),'z');h.print(root,'0',[8,7],[-5,-7,914.005],'#26343c');
 box(root,[.3,4,.02],[s.upperRadius,-3,914.03],m.ink);h.print(root,'mm',[10,5],[80,-16,914.01],'#26343c');
 const assembly=new THREE.Group();root.add(assembly);for(const f of platformParts(s)){if(offset&&['locator','post-foot','post','post-cap'].includes(f.tag))continue;if(f.type==='box')box(assembly,f.size,f.pos,f.tag.includes('index')?m.ink:m.metal);else if(f.type==='cylinder')cylinder(assembly,f.r,f.length,f.pos,f.tag==='disc'?m.metal:m.steel);}
 register('platform',assembly,['pick']);panel(assembly,[120,9],[60,-9,4.001],radial(120),'z');
 box(assembly,[.3,5,.02],[s.lowerRadius,-3,4.03],m.ink);h.print(assembly,'mm',[10,5],[110,-18,4.01],'#26343c');
 const clamps={};
 let sample=null;
 if(!offset){
 // Crosshairs and sparse concentric marks are native fixture markings.
 box(assembly,[47,.4,.1],[0,0,16.06],m.ink);box(assembly,[.4,47,.1],[0,0,16.06],m.ink);
 for(const [id,k]of [['front',-1],['back',1]]){const g=new THREE.Group();assembly.add(g);for(const f of clampParts(k))if(f.type==='box')box(g,f.size,f.pos,m.metal);ring(g,3.8,8,14,[0,k*114,7],m.steel,'z');const knob=new THREE.Group();knob.position.set(0,k*114,17.5);g.add(knob);ring(knob,3.8,10,7,[0,0,0],m.black,'z');for(let i=0;i<36;i++){const a=i*Math.PI/18,o=box(knob,[1,1.1,5],[10*Math.cos(a),10*Math.sin(a),0],m.black);o.rotation.z=a;}box(knob,[4,.8,.2],[7,0,3.6],m.white);register('clamp:'+id,knob,['turn']);clamps[id]={g,knob};}
 sample=new THREE.Group();root.add(sample);ring(sample,25,72,17.5,[0,0,-.25],caseMat,'z');ring(sample,25,72,.5,[0,0,8.75],m.steel,'z');ring(sample,67,68,.01,[0,0,9.005],m.ink,'z');h.print(sample,'X',[18,14],[0,-48,9.01],'#26343c');for(let i=0;i<6;i++){const a=i*Math.PI/3;stage.bolt(sample,[62*Math.cos(a),62*Math.sin(a),8.3],1.6,'z');}register('sample',sample,['pick']);
 }
 const fixture=offset?makeOffsetFixture(stage,assembly,s,z0):null;
 const cords=[];for(let i=0;i<3;i++){const a=i*2*Math.PI/3;ring(root,1.2,2.8,2,[s.upperRadius*Math.cos(a),s.upperRadius*Math.sin(a),900.5],m.steel,'x');ring(assembly,1.2,2.8,2,[s.lowerRadius*Math.cos(a),s.lowerRadius*Math.sin(a),7.5],m.steel,'x');const wire=cylinder(root,.45,1,[0,0,0],m.ink,'z');cords.push(wire);}
 if(!offset){const cert=texture(1200,780,c=>{c.fillStyle='#ece7dc';c.fillRect(0,0,1200,780);c.fillStyle='#24333c';c.textAlign='center';c.font='65px sans-serif';c.fillText('MASS CERTIFICATE',600,115);c.font='76px monospace';c.fillText('m0 = '+s.platformMass.toFixed(3)+' kg',600,295);c.fillText('mX = '+s.sampleMass.toFixed(3)+' kg',600,465);c.font='57px sans-serif';c.fillText('g = 9.80665 m/s²',600,660);});panel(root,[194,124],[-320,32.8,175],cert,'y');}
 const timer=offset?makeOffsetInstruments(stage,s):makeTimer(stage,s);
 return {...stage,assembly,fixture,controlPoint(id,view){if(id==='platform'){for(const [x,y] of [[110,0],[-65,-81],[65,-77],[-24,104]]){const p=project(view,[x*Math.cos(s.theta)-y*Math.sin(s.theta),x*Math.sin(s.theta)+y*Math.cos(s.theta),geometry(s).z+4.3]);if(stage.hit(p.x,p.y)?.id===id)return p;}}if(id==='sample'){const q=new THREE.Quaternion(...s.sample.orientation),v=new THREE.Vector3(48,-20,9.5).applyQuaternion(q).add(new THREE.Vector3(...s.sample.position)),p=project(view,v.toArray());if(stage.hit(p.x,p.y)?.id===id)return p;}return stage.controlPoint(id,view);},render(view){const z=geometry(s).z;assembly.position.z=z;assembly.rotation.z=s.theta;if(fixture)fixture.sync();else{sample.position.set(...s.sample.position);sample.quaternion.set(...s.sample.orientation);for(const id of ['front','back']){clamps[id].g.position.z=s.clamps[id];clamps[id].knob.rotation.z=-s.knobAngles[id];}}for(let i=0;i<3;i++){const a=i*2*Math.PI/3,A=new THREE.Vector3(s.upperRadius*Math.cos(a),s.upperRadius*Math.sin(a),900),B=new THREE.Vector3(s.lowerRadius*Math.cos(a+s.theta),s.lowerRadius*Math.sin(a+s.theta),z+8),d=B.clone().sub(A);cords[i].position.copy(A.add(B).multiplyScalar(.5));cords[i].quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),d.clone().normalize());cords[i].scale.z=d.length();}timer();stage.render(view);}};
}
