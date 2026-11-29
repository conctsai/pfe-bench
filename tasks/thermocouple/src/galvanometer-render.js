import {THREE,cameraFor,project} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {GALV,reflectedRay,spotReading,coilTemperatureReading,galvanometerFixtures} from './galvanometer.js';
import {nativePanel,readableFace,visiblePoint,clearSegment} from './native-view.js';

export function makeGalvanometer(stage,s){
 const {root,materials:m,box,cylinder,mesh,texture,register}=stage,h=hardware(stage);
 const cover=new THREE.MeshPhysicalMaterial({color:'#c6e4e7',transparent:true,opacity:.07,roughness:.12,side:THREE.DoubleSide,depthWrite:false});
 for(const f of galvanometerFixtures().filter(f=>f.tag.startsWith('galvo:window'))){const p=box(root,f.size,f.pos,cover);p.castShadow=false;}
 const mirror=new THREE.Group();mirror.position.set(...GALV.mirror);root.add(mirror);
 // The silvered front surface is exactly on the stated pivot plane. The
 // finite substrate lies behind that plane, rather than straddling it.
 box(mirror,GALV.mirrorSize,[0,GALV.mirrorSize[1]/2,0],m.metal);
 const reflecting=new THREE.MeshStandardMaterial({color:'#d8f3ef',metalness:.85,roughness:.07});
 const silver=mesh(mirror,new THREE.PlaneGeometry(25,25),reflecting);silver.rotation.x=Math.PI/2;
 const splitter=box(root,[13,.12,13],GALV.splitter,cover);splitter.rotation.x=Math.PI/4;splitter.castShadow=false;
 const red=new THREE.MeshBasicMaterial({color:'#ef3019'}),haloMaterial=new THREE.MeshBasicMaterial({color:'#ff7a27',transparent:true,opacity:.33,depthWrite:false});
 function ray(){const r=cylinder(root,1,1,[0,0,0],red);r.castShadow=false;r.userData.ignoreRay=true;r.userData.opticalRay=true;return r;}
 const beams=[ray(),ray(),ray()];
 function line(o,a,b,radius=.16){const av=new THREE.Vector3(...a),bv=new THREE.Vector3(...b),d=bv.clone().sub(av),length=d.length();o.position.copy(av.add(bv).multiplyScalar(.5));if(length>1e-8)o.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),d.clone().divideScalar(length));o.scale.set(radius,radius,length);}
 const ruler=texture(8192,512,c=>{
  c.fillStyle='#eeeede';c.fillRect(0,0,8192,512);c.strokeStyle='#23383b';c.fillStyle='#23383b';c.textAlign='center';c.textBaseline='middle';
  const u=x=>(x-(GALV.min-10))/(GALV.max-GALV.min+20)*8192;
  c.lineWidth=2;c.beginPath();c.moveTo(u(GALV.min),256);c.lineTo(u(GALV.max),256);c.stroke();
  for(let k=4*GALV.min;k<=4*GALV.max;k++){const x=k/4,major=k%40===0,whole=k%4===0,half=k%2===0;c.lineWidth=major?4:2;c.beginPath();c.moveTo(u(x),256);c.lineTo(u(x),major?95:whole?190:half?220:235);c.stroke();if(major){c.font='76px sans-serif';c.fillText(String(x),u(x),345);}if(k%80===0){c.font='54px sans-serif';c.fillText('mm',u(x),415);}}
 });
 const rulerPlane=nativePanel(stage,[440,50],[10,GALV.screenY-.1,125],ruler);
 const spot=new THREE.Group();root.add(spot);spot.userData.opticalRay=true;
 const halo=mesh(spot,new THREE.CircleGeometry(1.1,32),haloMaterial);halo.rotation.x=Math.PI/2;halo.castShadow=false;
 const slit=box(spot,[.10,.05,7.5],[0,-.04,0],red);slit.castShadow=false;register('galvo:spot',spot,[]);
 h.print(root,'mm',[16,8],[227,-203,110],'#172d32','y');
 const power=stage.knob(root,GALV.power,9,'y'),zero=stage.knob(root,GALV.zero,9,'y');register('power',power,['press']);register('zero',zero,['turn']);
 h.print(root,'⏻',[28,8],[-190,-215.2,44],'#e1e7e6','y');h.print(root,'0',[25,8],[180,-215.2,44],'#e1e7e6','y');
 h.print(root,'G-1',[258,8],[10,-215.2,35],'#e1e7e6','y');h.print(root,'INPUT >10 Mohm',[155,7],[10,-215.2,18],'#e1e7e6','y');
 const printed={L_mm:Number(GALV.L.toFixed(1)),R20_ohm:Number(GALV.R20.toFixed(1)),Tref_C:Number(GALV.Tref.toFixed(0)),alpha_Kinv:Number(GALV.alpha.toFixed(5)),field_deg:Number(GALV.fieldDeg.toFixed(2))};
 const certificate=texture(1024,448,c=>{c.fillStyle='#e9e9dc';c.fillRect(0,0,1024,448);c.fillStyle='#243734';c.textAlign='center';c.textBaseline='middle';c.font='40px sans-serif';c.fillText('G-1',512,40);c.font='46px sans-serif';c.fillText('SCREEN DISTANCE  '+printed.L_mm.toFixed(1)+' mm',512,125);c.fillText('Cu SENSE R20  '+printed.R20_ohm.toFixed(1)+' ohm / '+printed.Tref_C+' C',512,205);c.fillText('alpha20  '+printed.alpha_Kinv.toFixed(5)+' / K',512,285);c.fillText('B  '+printed.field_deg.toFixed(2)+'° FROM ZERO PLANE',512,380);});
 const orientation=texture(512,512,c=>{
  c.fillStyle='#d6d3bc';c.fillRect(0,0,512,512);c.strokeStyle='#34484b';c.fillStyle='#34484b';c.lineWidth=3;c.textAlign='center';c.textBaseline='middle';
  c.beginPath();c.arc(256,256,180,0,2*Math.PI);c.stroke();
  for(let a=0;a<360;a+=10){const t=a*Math.PI/180;c.beginPath();c.moveTo(256+160*Math.cos(t),256-160*Math.sin(t));c.lineTo(256+180*Math.cos(t),256-180*Math.sin(t));c.stroke();}
  c.font='30px sans-serif';c.fillText('0',466,256);c.fillText('90',256,44);c.fillText('ZERO PLANE',256,460);
  c.beginPath();c.moveTo(256,256);c.lineTo(435,256);c.stroke();
  const b=printed.field_deg*Math.PI/180;c.strokeStyle='#9c3724';c.lineWidth=7;c.beginPath();c.moveTo(256,256);c.lineTo(256+155*Math.cos(b),256-155*Math.sin(b));c.stroke();c.fillStyle='#9c3724';c.font='39px sans-serif';c.fillText('B',256+115*Math.cos(b),256-115*Math.sin(b));
 });
 const orientationFace=stage.panel(root,[40,40],[-180,-50,92.12],orientation,'z');if(orientationFace)orientationFace.castShadow=false;
 const certificateCenter=[GALV.card[0],-65.2,187],certificateFace=nativePanel(stage,[108,48],certificateCenter,certificate);
 h.print(root,'°C',[100,8],[GALV.card[0],-65.3,248],'#e1e7e6','y');
 const lcd=texture(512,176,()=>{}),lcdFace=nativePanel(stage,[84,22],GALV.card,lcd);register('galvo:coil',lcdFace,[]);
 for(const dx of [-56,56])for(const z of [163,251])stage.bolt(root,[GALV.card[0]+dx,-66,z],1.8,'y');
 let lastKey='',painted={power:false,x:NaN,coilC:NaN,point:null};
 return {
  update(){
   const r=reflectedRay(s);mirror.rotation.z=r.theta;root.updateWorldMatrix(true,true);
   const a=clearSegment(stage,GALV.source,GALV.splitter,[mirror,rulerPlane]);
   const b=clearSegment(stage,GALV.splitter,GALV.mirror,[mirror,rulerPlane]);
   const destination=r.visible?r.point:GALV.mirror.map((v,i)=>v+600*r.direction[i]);
   const c=clearSegment(stage,GALV.mirror,destination,[mirror,rulerPlane]);
   line(beams[0],GALV.source,a.end);line(beams[1],GALV.splitter,b.end);line(beams[2],GALV.mirror,c.end);
   beams[0].visible=s.power;beams[1].visible=s.power&&a.clear;beams[2].visible=s.power&&a.clear&&b.clear;
   s.opticalIlluminated=Boolean(s.power&&r.visible&&a.clear&&b.clear&&c.clear);
   spot.visible=s.opticalIlluminated;spot.position.set(r.point[0],GALV.screenY-.25,r.point[2]);
   painted={power:s.power,x:s.opticalIlluminated?spotReading(s):NaN,coilC:s.power?coilTemperatureReading(s):NaN,point:[r.point[0],GALV.screenY-.315,125]};
   power.quaternion.copy(power.userData.baseQuaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),s.power?Math.PI/2:0));zero.quaternion.copy(zero.userData.baseQuaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-s.zeroAdjust/.03*Math.PI*2));
   const key=[painted.power,painted.coilC].join();if(lcd&&key!==lastKey){lastKey=key;const c=lcd.canvas.getContext('2d');c.fillStyle='#c1cfba';c.fillRect(0,0,512,176);if(painted.power){c.fillStyle='#21382f';c.textAlign='right';c.textBaseline='middle';c.font='97px monospace';c.fillText(painted.coilC.toFixed(1),352,94);c.font='51px sans-serif';c.fillText('°C',488,104);}lcd.texture.needsUpdate=true;}
  },
  readings(view){
   const out={};
   if(readableFace(stage,view,certificateFace,certificateCenter,108,48,240,100))out.calibration={...printed};
   if(painted.power&&readableFace(stage,view,lcdFace,GALV.card,84,22,100,30))out.coilC=painted.coilC;
   if(Number.isFinite(painted.x)){
    const p=painted.point,cam=cameraFor(view),forward=cam.getWorldDirection(new THREE.Vector3());
    const l=project(view,[p[0]-.5,GALV.screenY-.1,130]),r=project(view,[p[0]+.5,GALV.screenY-.1,130]);
    const pixelsPerMm=Math.hypot((r.x-l.x)*1280,(r.y-l.y)*720);
    const major=GALV.mirror[0]+10*Math.round(painted.x/10),unit=GALV.mirror[0]+20*Math.round(painted.x/20);
    if(forward.y>.9995&&pixelsPerMm>=20&&visiblePoint(stage,view,p,spot)&&visiblePoint(stage,view,[major,GALV.screenY-.1,116.3],rulerPlane)&&visiblePoint(stage,view,[unit,GALV.screenY-.1,109.5],rulerPlane))out.x=painted.x;
   }
   return out;
  }
 };
}
