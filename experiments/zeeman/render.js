import {createStage,THREE,project} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {scopeImage,reading,AIR,KZEEMAN} from './physics.js';
import {FRAME_PARTS,STOP_PARTS,SCOPE_Y,CONTROLS} from './geometry.js';
export const FRONT={horizontal:18,vertical:43,zoom:1.1,target:[0,-45,125]};
export const ocularPoint=s=>[s.scan,SCOPE_Y-31.18,281.18+s.focus+s.row];
export function makeZeemanRenderer(canvas,s,options={}){
 const nativeSize=options.nativeSize??768,makeImage=options.scopeImage??scopeImage,channels=options.channels??[1,.2,.1];
 const stage=createStage(canvas),{root:main,materials:m,box,cylinder,mesh,texture,panel,register}=stage,h=hardware(stage),root=new THREE.Group();main.add(root);root.position.y=SCOPE_Y;
 function ring(parent,inner,outer,length,pos,material,axis='x'){const o=stage.ring(parent,inner,outer,length,pos,material,axis==='y'?'z':axis);if(axis==='y')o.rotation.x=Math.PI/2;return o;}

 stage.scene.traverse(o=>{if(o.isDirectionalLight&&o.castShadow){o.target.position.set(0,0,90);Object.assign(o.shadow.camera,{left:-400,right:400,top:350,bottom:-350});o.shadow.normalBias=.05;}});
 const brass=new THREE.MeshStandardMaterial({color:'#b09a57',metalness:.75,roughness:.3}),glass=new THREE.MeshPhysicalMaterial({color:'#b8d9dc',transparent:true,opacity:.4,roughness:.04,metalness:0,side:THREE.DoubleSide,depthWrite:false}),ink=new THREE.MeshBasicMaterial({color:'#253238'});
 box(main,[800,720,12],[0,0,-6],m.bench);box(root,[240,175,12],[0,0,6],m.black);for(const x of [-105,105])for(const y of [-70,70]){cylinder(root,9,4,[x,y,-.5],m.rubber);stage.bolt(root,[x,y,12.5],3);}
 for(const y of [-38,38]){cylinder(root,3,220,[0,y,28],m.steel,'x');for(const x of [-110,110]){box(root,[10,16,17],[x,y,20.5],m.blue);stage.bolt(root,[x,y,29.5],2);}}
 for(const part of STOP_PARTS){box(root,part.size,part.pos,m.blue);for(const y of [-40,50]){cylinder(root,2.5,28,[part.pos[0],y,26],m.steel);stage.bolt(root,[part.pos[0],y,50.6],2);}}
 cylinder(root,2,230,[0,-60,28],brass,'x');for(const x of [-100,100]){ring(root,2.15,6,8,[x,-60,28],m.metal,'x');box(root,[10,10,10],[x,-60,17],m.black);}
 const carriage=new THREE.Group();root.add(carriage);for(const part of FRAME_PARTS)box(carriage,part.size,part.pos,m.blue);for(const x of [-12,12])for(const y of [-38,38]){ring(carriage,3.15,7,10,[x,y,28],m.metal,'x');box(carriage,[10,12,2],[x,y,34],m.metal);}
 ring(carriage,2.15,5,13,[0,-60,28],brass,'x');box(carriage,[13,17,3],[0,-52,34],m.metal);register('carriage',carriage,['pick']);
 box(carriage,[29,4,8],[12.25,-50,45.5],m.metal);
 const head=new THREE.Group();carriage.add(head);box(head,[32,24,8],[0,50,49],m.black);box(head,[18,18,190],[0,60,148],m.black);for(const z of [65,90,115,140,165,190,215,240])stage.bolt(head,[0,50.4,z],2,'y');
 box(head,[25,50,16],[0,37,185],m.black);ring(head,12.2,17,42,[0,0,185],m.black,'z');
 const tube=new THREE.Group();head.add(tube);cylinder(tube,11,147,[0,0,156.5],m.metal);for(const z of [85,130,195,226])ring(tube,11.1,12.2,3,[0,0,z],m.black,'z');cylinder(tube,8,20,[0,0,73],m.black);ring(tube,5.8,8.8,3,[0,0,64],brass,'z');const objective=mesh(tube,new THREE.CircleGeometry(5.7,48),glass,[0,0,62.95]);objective.rotation.x=Math.PI;
 box(tube,[27,26,20],[0,0,232],m.black);const eyepiece=new THREE.Group();eyepiece.position.set(0,0,230);eyepiece.rotation.x=Math.PI/4;tube.add(eyepiece);cylinder(eyepiece,16,30,[0,0,17],m.black);ring(eyepiece,15.5,20,5,[0,0,34],m.metal,'z');ring(eyepiece,21.8,25,8,[0,0,40],m.rubber,'z');
 const scopeTex=texture(nativeSize,nativeSize,()=>{});if(scopeTex){const material=new THREE.MeshBasicMaterial({map:scopeTex.texture,side:THREE.FrontSide});const image=mesh(eyepiece,new THREE.CircleGeometry(21.8,96),material,[0,0,44.1]);image.castShadow=false;}
 const focus=stage.knob(head,[26,0,180],12,'x');register('focus',focus,['turn']);cylinder(head,3,10,[20,0,180],m.steel,'x');
 const drive=stage.knob(root,[115,-88,28],12,'y');box(root,[22,30,22],[115,-68,28],m.black);cylinder(root,3,14,[115,-80,28],m.steel,'y');register('scan',drive,['turn']);
 const lateral=stage.knob(carriage,[24,47,49],7,'x');register('row',lateral,['turn']);
 for(const x of [-30,60])box(root,[2,3,38],[x,-50.5,31],m.metal);box(root,[90,1,8],[15,-51.5,54],m.metal);const mainTex=texture(4320,384,c=>{c.fillStyle='#e3e8e6';c.fillRect(0,0,4320,384);c.fillStyle=c.strokeStyle='#17252d';c.lineWidth=2;for(let i=0;i<=160;i++){const v=i*.5,x=(v-20-s.zeroOffset+30)/90*4320;c.beginPath();c.moveTo(x,384);c.lineTo(x,i%10===0?210:i%2===0?260:310);c.stroke();if(i%10===0){c.font='114px sans-serif';c.textAlign='center';c.fillText(v,x,163);}}});panel(root,[90,8],[15,-52.11,54],mainTex,'y');
 const vernierTex=texture(2040,640,c=>{c.fillStyle='#d9e0de';c.fillRect(0,0,2040,640);c.fillStyle=c.strokeStyle='#19252c';for(let i=0;i<=50;i++){const x=(2+i*.49)/28.5*2040;c.lineWidth=i%10===0?3:2;c.beginPath();c.moveTo(x,0);c.lineTo(x,i%10===0?265: i%5===0?210:150);c.stroke();if(i%10===0){c.font='116px sans-serif';c.textAlign='center';c.fillText(i,x,460);}}});const vernier=panel(carriage,[28.5,8],[12.25,-52.11,45.5],vernierTex,'y');if(vernier)vernier.visible=s.instrument.readout==='mechanical';
 const lcdBody=box(root,[64,20,28],[-82,-54,72],m.black),lcdTex=texture(768,256,()=>{}),lcd=panel(root,[58,19],[-82,-64.11,75],lcdTex,'y'),zero=stage.knob(root,[-57,-67,61],3,'y');register('zero',zero,['press']);for(const part of [lcdBody,lcd,zero])if(part)part.visible=s.instrument.readout==='digital';if(s.instrument.readout==='digital'){for(const x of [-108,-56])cylinder(root,2,46,[x,-51,35],m.metal);h.print(root,'mm',[10,5],[-103,-64.3,61.5],'#dce4de','y');h.print(root,'0',[3,3],[-65,-64.3,61.5],'#dce4de','y');}else h.print(root,'mm',[4,2],[-26,-52.12,55],'#283438','y');
 const fold=new THREE.Group();carriage.add(fold);const mirror=mesh(fold,new THREE.BoxGeometry(18,18,.5),glass,[0,0,65]);mirror.rotation.x=-Math.PI/4;for(const x of [-12,12]){box(fold,[2,25,2],[x,0,55],m.black);box(fold,[2,2,14],[x,10,61],m.black);}
 // Optical axis runs along Y at Z=65 mm; the scope folds the focal plane upward.
 box(main,[104,440,12],[0,100,6],m.black);for(const y of [-100,0,100,200,300])for(const x of [-43,43])stage.bolt(main,[x,y,12.6],2.5);
 const copper=new THREE.MeshStandardMaterial({color:'#a9673d',metalness:.6,roughness:.4}),red=new THREE.MeshBasicMaterial({color:options.emissionColor??'#dc3c24'});
 box(main,[150,100,12],[0,260,18],m.black);box(main,[120,22,130],[0,309,77],m.metal);for(const z of [19,135])box(main,[120,70,14],[0,278,z],m.metal);
 for(const [z,length] of [[37.5,27],[109.5,61]])cylinder(main,18,length,[0,250,z],m.steel,'z');
 for(const z of [37,108]){ring(main,19,48,24,[0,250,z],copper,'z');for(const dz of [-13,13])ring(main,18.5,52,2,[0,250,z+dz],m.black,'z');for(let i=0;i<31;i++)ring(main,48,48.25,.45,[0,250,z-11.5+i*23/30],copper,'z');}
 const lampGlass=new THREE.MeshPhysicalMaterial({color:'#e6ad91',transparent:true,opacity:.35,roughness:.12,depthWrite:false});cylinder(main,4,24,[0,250,65],lampGlass);const emission=cylinder(main,1,15,[0,250,65],red);for(const z of [52.5,77.5])cylinder(main,4.2,1,[0,250,z],m.steel);box(main,[10,26,3],[0,266,51],m.black);box(main,[8,8,25],[0,277,39],m.black);
 box(main,[65,60,50],[-110,210,37],m.black);box(main,[90,60,100],[125,210,62],m.black);
 const meterTex=texture(600,240,()=>{});panel(main,[75,30],[125,179.8,84],meterTex,'y');h.print(main,'A',[8,8],[158,179.7,60],'#d9e3da','y');h.print(main,options.sourceLabel??'Cd red 643.8 nm',[62,10],[-110,179.8,56],'#e8d8c4','y');
 const tag=texture(1400,260,c=>{c.fillStyle='#e8e3d2';c.fillRect(0,0,1400,260);c.fillStyle='#263b44';c.textAlign='center';c.font='48px sans-serif';const rows=options.tagLines??['|I| = 1.000 A   ·   B at lamp','k = 13.9962449171 GHz/T   ·   n_air = 1.000277','d = '+s.nominalGap.toFixed(3)+' mm'];rows.forEach((text,i)=>c.fillText(text,700,[65,141,215][i]));});box(main,[225,44,1],[-200,80,.5],m.metal);panel(main,[225,44],[-200,80,1.1],tag);
 ring(main,22,28,7,[0,190,65],m.black,'y');cylinder(main,21.8,3,[0,190,65],glass,'y');box(main,[10,12,21],[0,190,25],m.steel);box(main,[55,35,7],[0,190,15.5],m.blue);
 for(const x of [-10.5,10.5])box(main,[9,1,30],[x,177,65],m.black);for(const z of [-10.5,10.5])box(main,[12,1,9],[0,177,65+z],m.black);
 const analyzerRoot=new THREE.Group();analyzerRoot.position.set(0,135,65);main.add(analyzerRoot);ring(analyzerRoot,22,28,7,[0,0,0],m.black,'y');const polarDisc=cylinder(analyzerRoot,21.8,.8,[0,0,0],glass,'y'),polarMark=new THREE.Group();analyzerRoot.add(polarMark);box(polarMark,[.8,.3,3],[0,-4.1,24],m.white);box(main,[10,12,21],[-33,135,25],m.steel);cylinder(main,2.5,59,[-33,135,65],m.steel);box(main,[55,35,7],[0,135,15.5],m.blue);
 const alphaTex=texture(512,128,()=>{});panel(main,[64,13],[0,115,28],alphaTex,'y');
 const etalon=new THREE.Group();etalon.position.set(0,80,65);main.add(etalon);ring(etalon,20.2,28,17,[0,0,0],m.black,'y');box(main,[10,12,22],[0,80,26],m.steel);box(main,[100,42,7],[0,80,15.5],m.blue);
 const rear=cylinder(etalon,20,3,[0,s.nominalGap/2+1.5,0],glass,'y'),frontPlate=new THREE.Group();etalon.add(frontPlate);cylinder(frontPlate,20,3,[0,-1.5,0],glass,'y');
 for(const x of [-24,24])for(const z of [-12,12])stage.bolt(etalon,[x,-9.5,z],1.8,'y');
 ring(main,22,28,7,[0,40,65],m.black,'y');cylinder(main,21.8,2,[0,40,65],glass,'y');box(main,[10,12,21],[0,40,25],m.steel);box(main,[55,35,7],[0,40,15.5],m.blue);h.print(main,'f 250 mm',[48,8],[0,21.8,21],'#283a44','y');
 const knobs={};for(const [id,c]of Object.entries(CONTROLS)){if(['scan','row','focus','zero'].includes(id))continue;const k=stage.knob(main,c.p,6,'y');register(id,k,[c.type]);knobs[id]=k;}
 for(const [id,label]of [['lamp','⏻'],['magnet','⏻'],['current','I'],['reverse','±'],['analyzer','α'],['filter','↔']]){const p=CONTROLS[id].p;h.print(main,label,[8,8],[p[0],p[1]+3.6,p[2]-11],'#d1dfd8','y');}
 // Small drive housings meet the stationary optical mount; adjustment axes are
 // constrained, with the glass surfaces retaining their actual microscopic gap.
 for(const z of [40,65])box(main,[33,6,6],[-49.5,151,z],m.steel);
 for(const id of ['gap','wedgeU','wedgeV','tiltU','tiltV','analyzer','filter']){const p=CONTROLS[id].p;box(main,[14,18,14],[p[0],p[1]+11,p[2]],m.black);}
 h.cable(main,[[125,240,60],[130,280,30],[70,300,32],[48,250,28]],m.rubber,1.5);h.cable(main,[[-110,240,37],[-90,290,30],[0,280,48],[0,266,51]],m.rubber,1.2);
 const extra=options.extra?.(stage,s)??{};
 let cached=null,lastImage='',lastReading='',lastCurrent='',lastAlpha='';
 function updateImage(){const key=[s.scan,s.row,s.focus,s.gap,s.wedgeU,s.wedgeV,s.tiltU,s.tiltV,s.analyzer,s.analyzerIn,s.lamp,s.actualCurrent.toFixed(8),s.turns,options.imageKey?.(s)].join();if(lastImage===key)return;lastImage=key;cached=makeImage(s);if(scopeTex){const c=scopeTex.canvas.getContext('2d'),out=c.createImageData(nativeSize,nativeSize);for(let i=0;i<cached.pixels.length;i++){const v=cached.pixels[i];out.data[4*i]=v*channels[0];out.data[4*i+1]=v*channels[1];out.data[4*i+2]=v*channels[2];out.data[4*i+3]=255;}c.putImageData(out,0,0);c.strokeStyle='#a0a69e';c.lineWidth=1;c.beginPath();c.moveTo(0,nativeSize/2);c.lineTo(nativeSize,nativeSize/2);c.moveTo(nativeSize/2,0);c.lineTo(nativeSize/2,nativeSize);c.stroke();scopeTex.texture.needsUpdate=true;}}
 function update(){carriage.position.x=s.scan;fold.position.z=s.row;tube.position.z=20+s.focus+s.row;frontPlate.position.y=s.nominalGap/2-s.gap;frontPlate.rotation.set(s.wedgeV*1e-6,0,-s.wedgeU*1e-6);etalon.rotation.set(s.tiltV*Math.PI/180,0,-s.tiltU*Math.PI/180);const flip=s.analyzerIn?0:Math.PI/2;analyzerRoot.position.set(-33+33*Math.cos(flip),135-33*Math.sin(flip),65);analyzerRoot.rotation.z=-flip;polarMark.rotation.y=s.analyzer*Math.PI/180;emission.visible=s.lamp;
  for(const [o,a]of [[drive,s.driveTurns*2*Math.PI],[focus,s.focus/.5*2*Math.PI],[lateral,s.row/.25*2*Math.PI]])h.spin(o,-a);
  for(const [id,k]of Object.entries(knobs)){const value=id==='current'?s.current/.25:id==='analyzer'?s.analyzer/30:id==='gap'?(s.gap-s.nominalGap)/.001:id.startsWith('wedge')?s[id]/2:id.startsWith('tilt')?s[id]/.02:(id==='filter'?s.analyzerIn:s[id])?.25:0;h.spin(k,value*2*Math.PI*(CONTROLS[id].type==='turn'?-1:1));}
  const val=reading(s).toFixed(3);if(lcdTex&&val!==lastReading){lastReading=val;const c=lcdTex.canvas.getContext('2d');c.fillStyle='#afc0ad';c.fillRect(0,0,768,256);c.fillStyle='#19332a';c.textAlign='center';c.font='148px monospace';c.fillText(val,384,184);lcdTex.texture.needsUpdate=true;}
  const current=(s.actualCurrent>=0?'+':'−')+Math.abs(s.actualCurrent).toFixed(3);if(meterTex&&current!==lastCurrent){lastCurrent=current;const c=meterTex.canvas.getContext('2d');c.fillStyle='#b4c5af';c.fillRect(0,0,600,240);c.fillStyle='#19352d';c.textAlign='center';c.font='122px monospace';c.fillText(current,300,168);meterTex.texture.needsUpdate=true;}
  if(alphaTex&&lastAlpha!==s.analyzer.toFixed(1)){lastAlpha=s.analyzer.toFixed(1);const c=alphaTex.canvas.getContext('2d');c.fillStyle='#dbe1d9';c.fillRect(0,0,512,128);c.fillStyle='#293a40';c.font='70px monospace';c.textAlign='center';c.fillText('α '+lastAlpha+'°',256,94);alphaTex.texture.needsUpdate=true;}extra.update?.();updateImage();
 }
 return {...stage,render(view){update();stage.render(view);},scopeImage(){updateImage();return cached;},controlPoint(id,view){if(id==='carriage'){const p=project(view,[s.scan,SCOPE_Y-45,42]);if(stage.hit(p.x,p.y)?.id===id)return p;}return stage.controlPoint(id,view);}};
}
