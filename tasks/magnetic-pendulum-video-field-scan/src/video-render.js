import {THREE,createStage} from '../shared/stage.js';
import {V,cameraPosition} from './video-geometry.js';
import {buildVideoApparatus} from './video-apparatus.js';
import {videoAudit} from './video-audit.js';

export function makeVideoRenderer(canvas,state,renderSize=[2560,1440],readDisplay){
 const stage=createStage(canvas,{renderSize}),{root,box,cylinder,texture,panel,materials:m}=stage;
 const apparatus=buildVideoApparatus(stage,state),{h,fixed,navy,cream,moving,activePlate,spare,probe}=apparatus;
 const [cx,cy,bottom]=V.console,[cw,cd,ch]=V.consoleSize,frontY=cy-cd/2;
 const consoleGroup=new THREE.Group();root.add(consoleGroup);
 consoleGroup.position.set(cx,cy,bottom+ch/2);consoleGroup.rotation.x=Math.PI/2;
 fixed(h.housing(consoleGroup,[cw,ch,cd],[0,0,0],navy,9),'console');
 const face=new THREE.Group();root.add(face);face.position.set(cx,frontY-.2,bottom);face.rotation.x=Math.PI/2;
 const print=(s,w,z,x=0,size=10)=>h.print(face,s,[w,size],[x,z-bottom,.3],'#eee9d5');

 const [sx,sy,sz]=V.screen,[sw,sh]=V.screenSize;
 box(root,[sw+10,5,sh+10],[sx,sy+1,sz],m.black);
 const lcd=texture(1600,920,()=>{});panel(root,[sw,sh],[sx,sy-2.5,sz],lcd,'y');
 const setting=texture(1600,70,()=>{});panel(face,[cw-24,19],[0,201-bottom,.6],setting);
 const knobs={};
 const labels={frame:['FRAME JOG','120 frames / rev'],field:['CURRENT TAP','0 / .70 / 1.05 / 1.40 A'],
  launch:['LAUNCH / deg','4–12 / 1 deg per rev'],probe:['HALL Z / mm','0–140 / 20 mm per rev']};
 for(const id of ['frame','field','launch','probe']){
  const p=V.controls[id],local=[p[0]-cx,p[2]-bottom,frontY-p[1]];
  cylinder(face,21,1,[local[0],local[1],1],m.metal);cylinder(face,19,1,[local[0],local[1],1.7],m.ink);
  const div=id==='field'?4:12;
  for(let i=0;i<div;i++){
   const a=i*2*Math.PI/div,t=box(face,[1,3,.4],[local[0]+24*Math.sin(a),local[1]+24*Math.cos(a),.8],cream);t.rotation.z=-a;
  }
  knobs[id]=h.dialKnob(face,local,15);stage.register(id,knobs[id],['turn']);

 }
 const red=stage.mat('#b33832',.1,.5),green=stage.mat('#268960',.1,.5),amber=stage.mat('#bb842f',.2,.5);
 const buttons=[['record','REC / STOP',red],['reset','BRAKE',amber],['release','RELEASE',green],['plate','PLATE',m.black],
  ['home','|<  ZERO',m.black],['prev','< FRAME',m.black],['next','FRAME >',m.black],['clip','CLIP',m.black],['crop','CROP',m.black],['magnet','COILS',red]];
 for(const [id,label,color] of buttons){
  const p=V.controls[id],q=[p[0]-cx,p[2]-bottom,frontY-p[1]];
  cylinder(face,id==='magnet'?9:11,2,[q[0],q[1],1.6],m.metal);
  const cap=cylinder(face,id==='magnet'?7:9,5,q,color);stage.register(id,cap,['press']);

 }
 const lamp=stage.mat('#3c4944',.1,.4);cylinder(face,3,1,[0,132-bottom,2],lamp);


 // A second genuine render through the calibrated fixed camera supplies the video
 // image. We retain sampled positions rather than storing 8 x 3841 RGB bitmaps.
 // Playback re-renders the recorded geometry, NOT the current live rotor angle.
 const imageCamera=new THREE.PerspectiveCamera(2*Math.atan(V.camera.height/(2*V.camera.focalPx))*180/Math.PI,
  V.camera.width/V.camera.height,20,4000);
 imageCamera.up.set(0,0,1);imageCamera.position.set(...cameraPosition());
 imageCamera.lookAt(V.pivot[0],V.pivot[1],V.camera.axisZ);imageCamera.updateMatrixWorld(true);
 let frameRenderer=null;
 if(canvas && canvas.dataset?.ulabBuildOnly!=='1'){
  frameRenderer=new THREE.WebGLRenderer({canvas:document.createElement('canvas'),antialias:true,preserveDrawingBuffer:true});
  frameRenderer.setSize(V.camera.width,V.camera.height,false);frameRenderer.setPixelRatio(1);
  frameRenderer.outputColorSpace=THREE.SRGBColorSpace;
 }
 function pose(thetaRad,plate,probeMm){
  moving.rotation.y=-thetaRad;activePlate.solid.visible=plate==='solid';activePlate.slotted.visible=plate==='slotted';
  spare.solid.visible=plate!=='solid';spare.slotted.visible=plate!=='slotted';
  probe.position.z=V.hall.parkZ-probeMm;root.updateWorldMatrix(true,true);
 }
 function paintLCD(r){
  if(!lcd) return;
  const c=lcd.canvas.getContext('2d'),f=r.frame;
  c.fillStyle='#102632';c.fillRect(0,0,1600,920);c.fillStyle='#e4f1e8';c.textBaseline='middle';
  const text=(s,x,y,size,color='#e4f1e8')=>{c.fillStyle=color;c.font=`${size}px monospace`;c.textAlign='left';c.fillText(s,x,y,1580-x);};
  const title=r.mode==='LIVE'?'LIVE CAMERA':`${r.mode} / C${String((r.selectedClip??0)+1).padStart(2,'0')} / ${f.plate.toUpperCase()}`;
  text(title,22,38,42);text(r.recording?'● REC':r.armed?'● ARMED':'',1220,38,35,r.recording?'#ff857d':'#f7d481');
  const crop=r.crop?V.camera.crop:[0,0,V.camera.width,V.camera.height],X=20,Y=88,W=1024,H=768;
  if(frameRenderer) c.drawImage(frameRenderer.domElement,...crop,X,Y,W,H);
  c.strokeStyle='#7ea6b3';c.lineWidth=2;c.strokeRect(X,Y,W,H);
  text(f.index===null?'FRAME  --':`FRAME ${String(f.index).padStart(4,'0')}`,1080,113,39);
  text('t / s',1080,184,29);text(f.time.toFixed(5),1080,238,57);

  text('CLOCK 120.000 fps',1080,519,30);
  text(`${r.frameCount} frames / C${r.clipCount}`,1080,563,29);
  text(`CLIP I ${r.clip?r.clip.currentA.toFixed(3):'---'} A`,1080,619,33);
  text('HALL '+r.hallV.toFixed(4)+' V',1080,680,38,'#f9e5ab');

  text(`I ${r.currentA.toFixed(3)} A / TAP ${r.tap}`,1080,788,31);
  text(r.crop?'CROP 420,530 / 440 x 330 px':'FULL SENSOR / 1280 x 960 px',25,886,29,'#b8cfda');

  lcd.texture.needsUpdate=true;
 }
 function paintSettings(r){
  if(!setting) return;const c=setting.canvas.getContext('2d');c.fillStyle='#dbe5cf';c.fillRect(0,0,1600,70);
  c.fillStyle='#173d38';c.font='36px monospace';c.textAlign='center';c.textBaseline='middle';

  setting.texture.needsUpdate=true;
 }
 const audit=videoAudit(root,moving,probe,apparatus.obstacles,knobs);
 let lastImage='',lastDisplay='';
 function sync(){
  const r=readDisplay(),f=state.videoFrame,key=JSON.stringify([f.thetaRad,f.plate,f.probeMm]);
  if(frameRenderer && key!==lastImage){
   pose(f.thetaRad,f.plate,f.probeMm);frameRenderer.render(stage.scene,imageCamera);lastImage=key;
  }
  pose(state.thetaDeg*Math.PI/180,state.plate,state.probeMm);
  for(const id of Object.keys(knobs)) h.spin(knobs[id],-2*Math.PI*state.winding[id]);
  lamp.color.set(state.magnet?'#6bdd98':'#3c4944');lamp.emissive.set(state.magnet?'#17582e':'#000000');
  const displayKey=JSON.stringify(r);
  if(lastDisplay!==displayKey){paintLCD(r);paintSettings(r);lastDisplay=displayKey;}
  audit.observe();
 }
 const render=stage.render,destroy=stage.destroy;sync();
 const pixelCanvas=frameRenderer?document.createElement('canvas'):null;if(pixelCanvas){pixelCanvas.width=V.camera.width;pixelCanvas.height=V.camera.height;}
 const pixelContext=pixelCanvas?.getContext('2d',{willReadFrequently:true});
 return {...stage,imageCamera,videoPixels(){if(!frameRenderer)throw Error('No rendered footage');pixelContext.drawImage(frameRenderer.domElement,0,0);return pixelContext.getImageData(0,0,V.camera.width,V.camera.height);},render(view){sync();render(view);},audit:audit.report,
  destroy(){frameRenderer?.dispose();destroy();}};
}
