import {createStage,THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {quaternion} from '../../core/geometry.js';
import {G,FIXTURES,PROBE} from './geometry.js';
export const FRONT={horizontal:0,vertical:57,zoom:1.45,target:[-30,10,45]};
export function makeFieldRenderer(canvas,s,measurement,renderSize){
 const stage=createStage(canvas,{renderSize}),{root,materials:m,box,cylinder,mesh,panel,texture,register,bolt}=stage,h=hardware(stage);
 m.wood=new THREE.MeshStandardMaterial({color:'#6a4f39',roughness:.75});m.sheet=new THREE.MeshStandardMaterial({color:'#30473f',roughness:.8});m.green=new THREE.MeshStandardMaterial({color:'#2b4944',metalness:.3,roughness:.4});m.brass=new THREE.MeshStandardMaterial({color:'#ba9854',metalness:.8,roughness:.35});const red=new THREE.MeshStandardMaterial({color:'#b44135',roughness:.65});
 for(const f of FIXTURES){if(['board','meter','source'].includes(f.id))h.housing(root,f.size,f.position,m[f.material],6);else box(root,f.size,f.position,m[f.material]);}
 const grid=texture(2160,1680,c=>{c.fillStyle='#30473f';c.fillRect(0,0,2160,1680);c.lineWidth=1;for(let x=-180;x<=180;x++){const px=(x+180)*6;c.strokeStyle=x%10===0?'#71867d':'#3e554c';c.lineWidth=x%10===0?1.7:.8;c.beginPath();c.moveTo(px,0);c.lineTo(px,1680);c.stroke();}for(let y=-140;y<=140;y++){const py=(140-y)*6;c.strokeStyle=y%10===0?'#71867d':'#3e554c';c.lineWidth=y%10===0?1.7:.8;c.beginPath();c.moveTo(0,py);c.lineTo(2160,py);c.stroke();}
  c.strokeStyle='#cbd4c2';c.lineWidth=3;c.beginPath();c.moveTo(0,840);c.lineTo(2134,840);c.moveTo(2112,824);c.lineTo(2134,840);c.lineTo(2112,856);c.moveTo(1080,1680);c.lineTo(1080,26);c.moveTo(1064,48);c.lineTo(1080,26);c.lineTo(1096,48);c.stroke();c.fillStyle='#e1e6d6';c.font='28px sans-serif';c.textAlign='center';c.textBaseline='middle';for(let x=-160;x<=160;x+=20)c.fillText(x,(x+180)*6,1646);for(let y=-120;y<=120;y+=20)c.fillText(y,40,(140-y)*6);c.font='36px sans-serif';c.fillText('x / mm',2055,795);c.fillText('y / mm',1166,52);
  const px=(s.point[0]+180)*6,py=(140-s.point[1])*6;c.strokeStyle='#f4df74';c.lineWidth=3;c.beginPath();c.arc(px,py,12,0,2*Math.PI);c.moveTo(px-22,py);c.lineTo(px+22,py);c.moveTo(px,py-22);c.lineTo(px,py+22);c.stroke();c.fillStyle='#f4df74';c.font='40px sans-serif';c.fillText('P',px+35,py-30);
 });const gridPanel=panel(root,[360,280],[-180,0,G.surface],grid);if(gridPanel){gridPanel.material.polygonOffset=true;gridPanel.material.polygonOffsetFactor=-1;gridPanel.material.polygonOffsetUnits=-1;}
 h.print(root,`P = (${s.point[0]}, ${s.point[1]}) mm    U_AB = +${s.targetVoltage.toFixed(3)} V`,[302,11],[-180,154,24.3]);
 for(const x of [-375,15])for(const y of [-152,152]){box(root,[16,12,2],[x,y,25],m.black);bolt(root,[x,y,26.5],2);}
 const posts=[];for(let i=0;i<s.electrodes.length;i++){const e=s.electrodes[i],p=[G.center[0]+e.x,e.y,G.surface+8];if(e.kind==='disk')cylinder(root,e.radius,16,p,m.brass);else box(root,[e.width,e.height,16],p,m.brass);posts.push(h.terminal(root,[p[0],p[1],G.surface+17],i?m.blue:red));h.print(root,i?'B':'A',[10,10],[p[0]+(i?-1:1)*4,p[1]-10,G.surface+16.2]);}
 box(root,[204,122,2],[205,161,49],m.metal);box(root,[194,116,4],[205,-55,64],m.black);
 // Physical frame and protective glazing keep the movable probe outside the needle/display cavity.
 for(const x of [-95,95])box(root,[4,116,3],[205+x,-55,67.5],m.black);for(const y of [-56,56])box(root,[186,4,3],[205,-55+y,67.5],m.black);const glass=new THREE.MeshPhysicalMaterial({color:'#e6f0ee',transparent:true,opacity:.06,roughness:.1,metalness:0,depthWrite:false});box(root,[194,116,1],[205,-55,68.5],glass);
 const sourceDisplay=texture(640,180,()=>{});panel(root,[150,42],[205,183,50.2],sourceDisplay);
 const supplyKnob=h.dialKnob(root,[205,114,55],18);register('source:voltage',supplyKnob,['turn']);cylinder(root,3,8,[205,114,49],m.steel);
 const buttons={};function button(id,pos,label){const g=new THREE.Group();g.position.set(...pos);root.add(g);cylinder(g,8,2,[0,0,-2],m.metal);cylinder(g,6,5,[0,0,0],m.black);register(id,g,['press']);h.print(root,label,[43,10],[pos[0],pos[1]-20,pos[2]-3]);buttons[id]=g;}
 button('source:power',[125,121,53],'POWER');button('source:reverse',[285,121,53],'A ↔ B');button('meter:power',[135,-147,67],'POWER');button('meter:short',[275,-147,67],'SHORT');
 const zeroKnob=h.dialKnob(root,[205,-147,67],11);register('meter:zero',zeroKnob,['turn']);cylinder(root,2,8,[205,-147,62],m.steel);h.print(root,'0',[9,9],[205,-169,63]);
 const lcd=texture(768,512,()=>{}),digital=panel(root,[186,108],[205,-55,66.2],lcd);if(digital)digital.visible=s.instrument.meter==='digital';
 const dial=texture(768,512,c=>{c.fillStyle='#ece8d5';c.fillRect(0,0,768,512);c.strokeStyle='#29332b';c.fillStyle='#29332b';c.textAlign='center';c.textBaseline='middle';const sx=768/186,sy=512/108;for(let i=-120;i<=120;i++){const v=i/10,a=v*5*Math.PI/180,r=i%20===0?59:i%10===0?62:64;c.lineWidth=i%10===0?1.8:.9;c.beginPath();c.moveTo(384+r*Math.sin(a)*sx,428-r*Math.cos(a)*sy);c.lineTo(384+66*Math.sin(a)*sx,428-66*Math.cos(a)*sy);c.stroke();if(i%20===0){c.font='23px sans-serif';c.fillText(v,384+75*Math.sin(a)*sx,428-75*Math.cos(a)*sy);}}c.font='36px sans-serif';c.fillText('V',384,340);});const analog=panel(root,[186,108],[205,-55,66.2],dial);if(analog)analog.visible=s.instrument.meter==='analog';
 const needle=new THREE.Group();needle.position.set(205,-55+54-428/512*108,67.2);root.add(needle);box(needle,[.65,64,.6],[0,32,0],red);cylinder(needle,3,1.2,[0,0,0],m.black);needle.visible=s.instrument.meter==='analog';
 const ledMaterial=new THREE.MeshBasicMaterial({color:'#25352b'});cylinder(root,3,1,[205,14,63],ledMaterial);h.print(root,'INPUT   10 MΩ',[75,9],[205,1,66.5]);
 const a=h.terminal(root,[125,211,51],red),b=h.terminal(root,[285,211,51],m.blue),com=h.terminal(root,[125,0,63],m.blue),input=h.terminal(root,[285,0,63],red);
 h.print(root,'A',[12,9],[125,195,50.2]);h.print(root,'B',[12,9],[285,195,50.2]);
 h.cable(root,[a,[95,259,45],[-370,230,48],posts[0]],red,1.7);h.cable(root,[b,[354,252,31],[45,220,20],posts[1]],m.blue,1.7);h.cable(root,[b,[353,192,20],[348,-15,25],[125,-10,65],com],m.blue,1.5);
 const probe=new THREE.Group();root.add(probe);register('probe',probe,['pick']);for(const p of PROBE){if(p.type==='ball')mesh(probe,new THREE.SphereGeometry(p.radius,32,24),m[p.material],p.position);else cylinder(probe,p.id==='grip'?p.radius-.4:p.radius,p.length,p.position,m[p.material]);}
 for(let z=42;z<=72;z+=3)cylinder(probe,5.2,.8,[0,0,z],m.black);h.print(probe,'V',[5,6],[0,-5.05,60],'#dce4df','y');
 const lead=new THREE.Mesh(new THREE.BufferGeometry(),m.rubber);root.add(lead);let oldPose='';
 function update(){const q=quaternion(s.pose);probe.position.set(s.pose.x,s.pose.y,s.pose.z);probe.quaternion.set(...q);const k=JSON.stringify(s.pose);if(k!==oldPose){oldPose=k;probe.updateWorldMatrix(true,true);const p=new THREE.Vector3(0,0,91).applyMatrix4(probe.matrixWorld);lead.geometry.dispose();lead.geometry=new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(...input),new THREE.Vector3(350,-50,100),new THREE.Vector3(p.x+60,p.y-40,Math.max(120,p.z+20)),p]),64,1.1,10,false);}
  h.spin(supplyKnob,(225-s.voltage/12*270)*Math.PI/180);h.spin(zeroKnob,-s.zeroAdjust/.1*2*Math.PI);needle.rotation.z=-s.reading*5*Math.PI/180;
  for(const [id,g]of Object.entries(buttons)){const active=id==='source:power'?s.power:id==='source:reverse'?s.reverse:id==='meter:power'?s.meterPower:s.shorted;g.children[1].position.z=active?-1:0;}
  const reading=measurement();ledMaterial.color.set(!reading.power?'#25352b':reading.shorted?'#dfa43d':reading.contact?'#48c77b':'#8c3c2e');
  if(lcd){const c=lcd.canvas.getContext('2d');c.fillStyle='#16251e';c.fillRect(0,0,768,512);if(reading.power){c.fillStyle='#c5e2b2';c.textAlign='center';c.textBaseline='middle';c.font='100px monospace';c.fillText(reading.text,384,220);c.font='44px sans-serif';c.fillText('V',384,355);}lcd.texture.needsUpdate=true;}
  if(sourceDisplay){const c=sourceDisplay.canvas.getContext('2d');c.fillStyle='#1c272d';c.fillRect(0,0,640,180);c.fillStyle=s.power?'#d3e4b6':'#617267';c.font='65px monospace';c.textAlign='center';c.textBaseline='middle';c.fillText((s.power?(s.reverse?-s.voltage:s.voltage):0).toFixed(3)+' V',320,90);sourceDisplay.texture.needsUpdate=true;}
 }
 return {...stage,render(view){update();stage.render(view);}};
}
