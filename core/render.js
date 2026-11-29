import {jawOutline,profileGeometry,knurlGeometry,SUPPORT} from './mechanical.js';
import {engravedScale} from './engraved_scale.js';
import {knife,insideJaw} from './knife.js';
import {instrument,vernierScaleSpec,SLIDER_FRAME,FIXED_NECK,FIXED_UPPER_LINK,DIGITAL_HOUSING,backParts} from './instruments.js';
import {specimenMesh} from './specimen_mesh.js';
import * as THREE from './lib3d/vendor/three.module.js';
import {createInteraction} from './lib3d/interaction.js';
import {visual,quaternion,rad} from './geometry.js';
export const CANVAS=[1280,720],FOV=.4,MAX_ZOOM=1000;
export function cameraFor(view){
  const camera=new THREE.PerspectiveCamera(FOV,1280/720,.05,30000), d=720/(2*Math.tan(rad(FOV/2))*view.zoom);
  const [x,y,z]=view.target,h=rad(view.horizontal),v=rad(view.vertical);
  camera.up.set(0,1,0);camera.near=Math.max(.05,d/8);camera.far=d+2000;camera.updateProjectionMatrix();camera.position.set(x+d*Math.sin(h)*Math.cos(v),-y+d*Math.sin(v),z+d*Math.cos(h)*Math.cos(v));
  camera.lookAt(x,-y,z);camera.updateMatrixWorld(true);return camera;
}
export function pixel(view,p){const v=new THREE.Vector3(p[0],-p[1],p[2]).project(cameraFor(view));return [640*(v.x+1),360*(1-v.y)];}
// Project a raised vernier line onto the main plane along the actual camera ray.
// Returns apparent mm for the chosen division; shared ONLY by oracle/audit.
export function apparentReading(R,view,index,divisions=50){
 const {pitch}=vernierScaleSpec(divisions);
 const c=cameraFor(view).position,x=R+index*pitch,z=.307;
 const projected=c.x+(x-c.x)*(c.z-.007)/(c.z-z);
 return projected-index*pitch;
}
export function makeRenderer(canvas,params,{interactionFactory=createInteraction,buildOnly=false,physicalFrame=false}={}){
 const spec=instrument(params),digital=spec.kind==='digital';
 const renderer=canvas&&!buildOnly?new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true}):null;renderer?.setPixelRatio(1);renderer?.setSize(1280,720,false);
 if(renderer){renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;}
 const scene=new THREE.Scene();scene.background=new THREE.Color('#d6d9dd');
 scene.add(new THREE.HemisphereLight('#f4f7ff','#7c858b',2.1));
 const light=new THREE.DirectionalLight('#ffffff',2);light.position.set(-100,200,400);scene.add(light);light.castShadow=true;light.shadow.mapSize.set(1024,1024);Object.assign(light.shadow.camera,{left:-350,right:350,top:250,bottom:-250,near:1,far:900});light.shadow.bias=-.0005;
 const rim=new THREE.DirectionalLight('#d6e5ff',1.2);rim.position.set(200,-150,100);scene.add(rim);
 if(canvas){const faces=Array.from({length:6},(_,i)=>{const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d'),g=ctx.createLinearGradient(0,0,128,128);g.addColorStop(0,'#75818f');g.addColorStop(.36,'#d4dce3');g.addColorStop(.47,'#ffffff');g.addColorStop(.54,'#9aa6b2');g.addColorStop(1,i===3?'#59636d':'#c9d3df');ctx.fillStyle=g;ctx.fillRect(0,0,128,128);return c;});const env=new THREE.CubeTexture(faces);env.colorSpace=THREE.SRGBColorSpace;env.needsUpdate=true;scene.environment=env;}
 const resources=[],group=new THREE.Group(),slider=new THREE.Group(),cylinder=new THREE.Group(),ticks=new THREE.Group(),fixtures=new THREE.Group();const root=new THREE.Group();root.scale.y=physicalFrame?1:-1;root.add(fixtures,group,slider,cylinder,ticks);scene.add(root);
 const mat=(color,lit=false)=>{const m=lit?new THREE.MeshStandardMaterial({color,roughness:.34,metalness:.82}):new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide});resources.push(m);return m;};
 const metal=mat('#b4bcc4',true),face=mat('#eef0ef'),ink=mat('#101820'),dark=mat('#59616b',true);
 const steel=mat('#d5dce0',true),black=mat('#343b45',true);
 function box(parent,x,y,z,w,h,d,m=metal){let g;
   if((m===metal||m===dark)&&Math.min(w,h,d)>1){const b=.12,sh=new THREE.Shape();sh.moveTo(-w/2+b,-h/2+b);sh.lineTo(w/2-b,-h/2+b);sh.lineTo(w/2-b,h/2-b);sh.lineTo(-w/2+b,h/2-b);sh.closePath();g=new THREE.ExtrudeGeometry(sh,{depth:d-2*b,bevelEnabled:true,bevelSize:b,bevelThickness:b,bevelSegments:2,steps:1});g.translate(0,0,-d/2+b);}
   else g=new THREE.BoxGeometry(w,h,d);
   const o=new THREE.Mesh(g,m);o.castShadow=true;o.receiveShadow=true;resources.push(g);o.position.set(x,y,z);parent.add(o);return o;
 }
 function mesh(parent,g,m,x=0,y=0,z=0){const o=new THREE.Mesh(g,m);o.castShadow=true;o.receiveShadow=true;resources.push(g);o.position.set(x,y,z);parent.add(o);return o;}
 function round(parent,x,y,z,r,h,m=metal){const g=new THREE.CylinderGeometry(r,r,h,48);g.rotateX(Math.PI/2);return mesh(parent,g,m,x,y,z);}
 function bolt(parent,x,y,z,r=1.5){round(parent,x,y,z,r,.65,steel);box(parent,x,y,z+.34,r*1.15,.25,.04,ink);}
 const tabletop=mat('#b9b9b5',true);tabletop.metalness=0;tabletop.roughness=.88;box(fixtures,90,25,-96,700,480,12,tabletop);
 // Two narrow beam clamps on broad feet. The caliper is above the work table.
 for(const x of [-18,spec.range+68]){box(fixtures,x,5,-87,28,35,6,dark);round(fixtures,x,5,-47,3.2,76,steel);box(fixtures,x,5,-7,15,17,8,dark);for(const y of [-6,16])bolt(fixtures,x,y,-83.6,2);}
 box(group,(spec.range+55)/2,5,-2.03,spec.range+71,10,4);
 for(const p of [FIXED_NECK,FIXED_UPPER_LINK])box(group,...p.position,...p.size);
 for(const [parent,sign] of [[group,1],[slider,-1]]){
   mesh(parent,profileGeometry(jawOutline(sign).map(([x,y])=>[x-sign*.16,y]),6,.16),metal,0,0,-1);for(const p of backParts(sign))box(parent,...p.position,...p.size,metal);
   // Ground contact strip is flush with the un-bevelled analytical face.
   box(parent,-sign*.2,34,-1,.4,32,6,steel);
   const {points,faces}=knife(sign),g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(points.flat(),3));g.setIndex(faces.flat());g.computeVertexNormals();mesh(parent,g,steel);
   const inside=insideJaw(sign);
   box(parent,...inside.rootPosition,...inside.rootSize);
   mesh(parent,profileGeometry(inside.profile,inside.profileDepth,0),steel,0,0,inside.profileZ);
   for(const brace of inside.braces)box(parent,...brace.position,...brace.size,steel);
 }
 for(const p of SLIDER_FRAME)box(slider,...p.position,...p.size);
 for(const x of [1,49])bolt(slider,x,15.7,.48,1.05);
 const rod=box(group,spec.range+57,5,-2,1,1,1,steel);
 const push=new THREE.Group();slider.add(push);box(push,20,22,1,14,8,4,dark);
 for(let i=-6;i<=6;i++)box(push,20+i,22,3.1,.3,7,.28,steel);
 const pushHand=new THREE.Group();pushHand.userData.raycastIgnore=true;slider.add(pushHand);
 for(const sign of [-1,1])box(pushHand,20+sign*8,22,4,2,10,3,mat('#ae8969',true));
 // The scale carrier and its engraved marks share the slider transform.
 const screw=new THREE.Group();screw.position.set(10,-8,0);slider.add(screw);
 round(slider,10,-8,.5,3,3,dark);round(screw,0,0,2,1.6,5,steel);
 for(let z=.2;z<4.2;z+=.55)round(screw,0,0,z,1.85,.15,dark);
 function knob(parent,r,height=3){const head=new THREE.Group();parent.add(head);mesh(head,knurlGeometry(r,height),metal);round(head,0,0,0,r-.12,height,metal);round(head,0,0,height/2+.015,r-.45,.06,steel);box(head,0,0,height/2+.06,r*1.4,.5,.07,ink);return head;}
 const screwHead=knob(screw,5);screwHead.position.z=5;
 const platform=new THREE.Group();fixtures.add(platform);
 box(platform,SUPPORT.x,SUPPORT.y,-1,SUPPORT.width,SUPPORT.height,2,mat('#717982',true));
 // Ground aluminium table with a native tapped mounting grid, no coloured mat.
 const tapped=mat('#41484f');
 for(let x=8;x<=84;x+=19)for(let y=-63;y<=81;y+=24)round(platform,x,y,.015,.65,.04,tapped);
 const jack=new THREE.Group();jack.position.set(115,112,-38);fixtures.add(jack);const wheel=knob(jack,7,4);
 round(jack,0,0,-4,3,5,dark);box(fixtures,109,104,-62,18,20,48,dark);
 // Three-millimetre base sits on the bench, and the two-millimetre top
 // rests on it at the lower travel stop without intersecting either surface.
 box(fixtures,SUPPORT.x,SUPPORT.y,-88.5,SUPPORT.baseWidth,SUPPORT.baseHeight,3,dark);
 // Under-base drive arm connects the outboard handwheel gearbox to the lead screw.
 const arm=box(fixtures,79,61,-91,12,124,6,dark);arm.rotation.z=-Math.atan2(66,104);
 const drive=round(fixtures,79,61,-89,2,124,steel);drive.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),new THREE.Vector3(66,104,0).normalize());
 box(fixtures,115,112,-88,28,27,4,dark);for(const x of [106,124])bolt(fixtures,x,119,-85.7,1.5);
 const posts=[];for(const x of [4,88])for(const y of [-75,93]){const post=round(fixtures,x,y,-50,2.6,70,steel);posts.push(post);round(platform,x,y,-5.5,4.1,7,dark);}
 for(const x of [-7,99])for(const y of [-84,102])bolt(fixtures,x,y,-86.65,1.6);
 const shaft=round(fixtures,46,9,-55,4,60,dark),threads=[];
 for(let z=-88;z<-12;z+=2)threads.push(round(fixtures,46,9,z,4.35,.45,steel));
 const R= params.D/2,r=params.d/2,H=params.H;
 const tubeMesh=specimenMesh(params),cg=new THREE.BufferGeometry();
 cg.setAttribute('position',new THREE.Float32BufferAttribute(tubeMesh.positions,3));
 cg.setAttribute('normal',new THREE.Float32BufferAttribute(tubeMesh.normals,3));resources.push(cg);
 const cm=new THREE.Mesh(cg,mat('#c9cdd0',true));cm.castShadow=true;cm.receiveShadow=true;cylinder.add(cm);
 // A physical tong indicates a held object without HUD text or numeric feedback.
 const hand=new THREE.Group();hand.userData.raycastIgnore=true;cylinder.add(hand);box(hand,R+2,0,H/2,5,8,3,mat('#ae8969',true));box(hand,R/2,0,H/2+2,R,3,2,dark);
 const labels=[];
 const mainScale=engravedScale(ticks,{min:-5,max:spec.range+50,pitch:1,y0:0,y1:10,z:.010,left:-5.5,right:spec.range+55.5,vernier:false,face,ink});
 const vernierTicks=new THREE.Group();ticks.add(vernierTicks);vernierTicks.visible=!digital;
 const graduation=spec.vernier??vernierScaleSpec();
 const vernierScale=engravedScale(vernierTicks,{min:0,max:graduation.divisions,pitch:graduation.pitch,y0:10,y1:17.5,z:.310,left:-1.5,right:50.5,vernier:true,face,ink});
 function label(text,x,y,size,z,vernier){
   if(!canvas)return;
   const c=document.createElement('canvas');c.width=512;c.height=256;const ctx=c.getContext('2d');ctx.font='160px "DejaVu Sans"';ctx.fillStyle='#101820';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,256,128);
   const t=new THREE.CanvasTexture(c);t.generateMipmaps=false;t.minFilter=THREE.LinearFilter;t.magFilter=THREE.LinearFilter;t.colorSpace=THREE.SRGBColorSpace;resources.push(t);
   const g=new THREE.PlaneGeometry(size*2,size),m=new THREE.MeshBasicMaterial({map:t,transparent:true,depthWrite:false,side:THREE.DoubleSide});resources.push(g,m);
   const o=new THREE.Mesh(g,m);o.scale.y=physicalFrame?1:-1;o.position.set(x,y,z);o.userData.raycastIgnore=true;ticks.add(o);labels.push({o,x,vernier});
 }
 for(let i=0;i<=spec.range+50;i+=10)label(String(i),i,3.4,3.2,.018,false);
 if(!digital){
  // Numerals are mark indices: 0,5,...,N. No resolution or division-count annotation is exposed.
  for(let i=0;i<=graduation.divisions;i+=graduation.majorEvery)label(String(i),i*graduation.pitch,12.55,1.6,.318,true);

 }
 let lcd=null,lastLcd=null;
 const digitalButtons=[];
 if(digital){
  const h=DIGITAL_HOUSING;box(slider,...h.position,...h.size,mat('#34414a',true));
  box(slider,30,6,8.03,46,11,.1,mat('#99a490'));
  for(const [id,x,color] of [['zero',17,'#d3b33d'],['power',43,'#b44a45']]){
   const b=box(slider,x,17,8.4,12,5,.8,mat(color));digitalButtons.push({id,object:b});
  }
  if(canvas){
   const c=document.createElement('canvas');c.width=768;c.height=192;
   const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;
   const g=new THREE.PlaneGeometry(45,10),m=new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide});
   const o=new THREE.Mesh(g,m);o.scale.y=physicalFrame?1:-1;o.position.set(30,6,8.1);slider.add(o);resources.push(texture,g,m);lcd={c,texture};
   for(const [text,x] of [['ZERO',17],['ON/OFF',43]]){
    const t=document.createElement('canvas');t.width=256;t.height=80;const ctx=t.getContext('2d');ctx.font='bold 36px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,128,40);
    const tex=new THREE.CanvasTexture(t),geo=new THREE.PlaneGeometry(11,3.5),matr=new THREE.MeshBasicMaterial({map:tex,transparent:true,side:THREE.DoubleSide});const ob=new THREE.Mesh(geo,matr);ob.scale.y=physicalFrame?1:-1;ob.position.set(x,17,8.85);ob.userData.raycastIgnore=true;slider.add(ob);resources.push(tex,geo,matr);
   }
  }
 }
 const interaction=interactionFactory(root);
 for(const b of digitalButtons)interaction.register({...b,hitScale:1,actions:['press']});
 interaction.register({id:'cylinder',object:cm,hitScale:1,actions:['pick']});
 interaction.register({id:'carriage',object:push,hitScale:1,actions:['pick']});
 interaction.register({id:'screw',object:screw,hitScale:1,actions:['turn']});
 interaction.register({id:'support',object:jack,hitScale:1,actions:['turn']});
 let viewCamera;
 function render(s){
   // Fixed engraving offset travels rigidly with the actual slider. Ignore any external R.
   const reading=s.opening+params.z-(digital?(s.displayZero??0):0);
   if(lcd){const text=s.power===false?'':(Object.is(Math.round(reading*100),-0)?'0.00':(Math.round(reading*100)/100).toFixed(2));
    if(lastLcd!==text){lastLcd=text;const c=lcd.c.getContext('2d');c.fillStyle='#a5b39a';c.fillRect(0,0,768,192);c.fillStyle='#15271a';c.font='bold 132px monospace';c.textAlign='right';c.textBaseline='middle';c.fillText(text,650,101);if(text){c.font='32px sans-serif';c.fillText('mm',744,135);}lcd.texture.needsUpdate=true;}}

   viewCamera=cameraFor(s.camera);slider.position.x=visual(s.opening);const g=visual(s.opening);rod.visible=g>0;rod.position.x=spec.range+57+g/2;rod.scale.x=Math.max(.25,g);screw.position.z=-1.5*(s.screwValue??(s.locked?1:0));screwHead.rotation.z=(s.screwValue??(s.locked?1:0))*Math.PI*2;
   cylinder.position.set(visual(s.pose.x),visual(s.pose.y),visual(s.pose.z));cylinder.quaternion.fromArray(quaternion(s.pose));hand.visible=s.held==='cylinder';pushHand.visible=s.held==='carriage';
   platform.position.z=visual(s.supportTop??-85);const postTop=platform.position.z-2;
   for(const p of posts){p.position.z=(-90+postTop)/2;p.scale.z=Math.max(.25,postTop+90)/70;}
   shaft.position.z=(-90+postTop)/2;shaft.scale.z=Math.max(.25,postTop+90)/60;
   for(const t of threads)t.visible=t.position.z<postTop-.5;
   wheel.rotation.z=(s.supportTop+85)/10*Math.PI*2;
   for(const {o,x,vernier} of labels)o.position.x=x+(vernier?reading:0);
   const pos=new THREE.Vector3(reading+24.5,-10,.307),a=pos.clone().project(viewCamera),b=pos.clone().add(new THREE.Vector3(1,0,0)).project(viewCamera);
   const markWidth=1.8/Math.max(.001,Math.abs(b.x-a.x)*640);
   mainScale.update(0,0,markWidth);vernierScale.update(reading,g,markWidth);
   scene.updateMatrixWorld(true);renderer?.render(scene,viewCamera);if(!buildOnly)interaction.capture(viewCamera);
 }
 return {render,interaction,assets:{root,fixtures,fixed:group,slider,cylinder,ticks},
  setPresence(p){group.visible=slider.visible=ticks.visible=p.instrument!==false;cylinder.visible=p.specimen!==false;},
  stats(){let triangles=0,maxTexture=0;root.traverse(o=>{if(o.isMesh)triangles+=(o.geometry.index?.count??o.geometry.attributes.position?.count??0)/3;});for(const r of resources)if(r.isTexture)maxTexture=Math.max(maxTexture,r.image.width,r.image.height);return {triangles,maxTexture,renderCalls:renderer?.info.render.calls};},destroy(){interaction.destroy();mainScale.destroy();vernierScale.destroy();resources.forEach(x=>x.dispose());scene.environment?.dispose();renderer?.dispose();}};
}
