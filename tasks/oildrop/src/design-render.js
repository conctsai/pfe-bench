import {createStage,THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {OPTICS,MECHANICS as M,mechanism,opticalSpots,knownReadings} from './geometry.js';
import {viscosity} from './physics.js';

export const DESIGN_FRONT={horizontal:8,vertical:23,zoom:1.0,target:[395,-40,170]};
export const measurementView={horizontal:0,vertical:0,zoom:2.25,target:[590,-118,214]};
export const supplyView={horizontal:0,vertical:0,zoom:2.7,target:[60,-242,149]};
export const chamberView={horizontal:15,vertical:18,zoom:2.9,target:[286,-35,178]};
export const calibrationView={horizontal:0,vertical:0,zoom:3.7,target:[810,-118,193]};

export function makeDesignRenderer(canvas,s,renderSize=[2560,1440],read) {
 const stage=createStage(canvas,{renderSize}),{root,materials:m,box,cylinder,mesh,texture,panel,register}=stage,h=hardware(stage);
 const a=s.apparatus,reversing=a.id==='field-reversal',z0=185+s.gap*500;
 const red=stage.mat('#a84d40'),green=stage.mat('#7eae67'),ivory=stage.mat('#d5d8cc');
 const glass=new THREE.MeshPhysicalMaterial({color:'#a7d5da',transparent:true,opacity:.25,roughness:.09,side:THREE.DoubleSide,depthWrite:false});
 const ring=(parent,inner,outer,length,pos,material,axis='z')=>{
  const o=stage.ring(parent,inner,outer,length,pos,material,axis==='y'?'z':axis);if(axis==='y')o.rotation.x=Math.PI/2;return o;
 };
 box(root,[1040,600,30],[420,0,-15],m.bench);
 for(const x of [5,820])for(const y of [-210,210])box(root,[42,42,480],[x,y,-270],m.black);
 // Same dimensioned objective and plate gap as the dynamics and Rapier contacts.
 box(root,[170,170,16],[280,60,8],m.black);
 cylinder(root,15,130,[280,60,81],m.steel);cylinder(root,22,35,[280,60,35],m.black);cylinder(root,65,12,[280,60,152],m.black);
 const chamber=new THREE.Group();chamber.position.set(280,60,185);root.add(chamber);
 cylinder(chamber,30,4,[0,0,-2],m.metal);cylinder(chamber,30,4,[0,0,s.gap*1000+2],m.metal);
 for(const angle of [Math.PI/4,3*Math.PI/4,5*Math.PI/4])cylinder(chamber,3,s.gap*1000,[27*Math.cos(angle),27*Math.sin(angle),s.gap*500],ivory);
 for(const [a0,a1]of [[-.25*Math.PI,.45*Math.PI],[.55*Math.PI,.9*Math.PI],[1.1*Math.PI,1.25*Math.PI]]){
  const shape=new THREE.Shape();shape.absarc(0,0,55,a0,a1,false);shape.absarc(0,0,39,a1,a0,true);shape.closePath();
  const geo=new THREE.ExtrudeGeometry(shape,{depth:28,bevelEnabled:false,curveSegments:48});geo.translate(0,0,-12);mesh(chamber,geo,m.black);
 }
 ring(chamber,30,55,3,[0,0,18],m.metal);cylinder(chamber,54,5,[0,0,22],m.black);
 cylinder(chamber,4,10,[0,0,29],m.steel);cylinder(chamber,2,8,[0,0,38],m.ink);
 cylinder(chamber,15,1,[0,-43,s.gap*500],glass,'y');cylinder(chamber,12,1,[-43,0,s.gap*500],glass,'x');
 if(!reversing)ring(chamber,31,36,2,[0,0,-2],green); // grounded guard outside the uniform-field aperture
 for(const [dy,mat]of [[-20,red],[20,m.black]])cylinder(root,5,12,[315,60+dy,213],mat);
 const micro=new THREE.Group(),fixed=new THREE.Group(),moving=new THREE.Group();root.add(micro);micro.add(fixed,moving);
 cylinder(moving,13,150,[280,-70,z0],m.black,'y');
 for(const y of M.flangeYs)ring(moving,12.8,18,2,[280,y,z0],m.metal,'y');
 cylinder(moving,11,.6,[280,6.3,z0],glass,'y');ring(moving,11,13,2,[280,6,z0],m.black,'y');
 for(const y of M.stopYs)ring(fixed,13.5,20,2,[280,y,z0],m.black,'y');ring(fixed,13.5,20,25,[280,-80,z0],m.black,'y');
 box(micro,[40,20,8],M.stageCentre,m.blue);box(micro,[24,20,mechanism(s).postHeight],[280,-80,mechanism(s).postCentre],m.blue);
 for(const z of M.stageStops)box(root,[60,35,2],[280,-80,z],m.black);
 box(root,[150,115,12],[280,-80,6],m.black);cylinder(root,12,120,[280,-80,72],m.steel);box(root,[60,35,6.5],[280,-80,135.25],m.black);
 for(const x of [249,311]){cylinder(root,3,13,[x,-80,145],m.steel);stage.bolt(root,[x,-80,152],3);}
 const coarse=stage.knob(root,[318,-128,144],13,'y'),fine=stage.knob(root,[242,-128,144],9,'y'),stageKnob=stage.knob(root,[345,-82,85],11,'y');
 register('focus:coarse',coarse,['turn']);register('focus:fine',fine,['turn']);register('stage',stageKnob,['turn']);
 for(const x of [242,318]){cylinder(root,3,35,[x,-107,144],m.steel,'y');box(root,[20,20,8],[x,-90,144],m.black);cylinder(root,4,128,[x,-90,76],m.steel);}
 box(root,[24,20,24],[345,-65,85],m.black);cylinder(root,3,20,[345,-75,85],m.steel,'y');cylinder(root,5,61,[345,-65,42.5],m.steel);
 h.print(root,'FOCUS  5 / 50 um/rev',[102,8],[280,-127,120],'#e4e8dd','y');
 h.print(root,'Z 100 um/rev',[62,8],[346,-90,62],'#e4e8dd','y');
 cylinder(root,19,35,[205,60,z0],m.blue,'x');cylinder(root,22,8,[187,60,z0],m.black,'x');
 cylinder(root,5,z0-29,[205,60,(z0-9)/2],m.steel);box(root,[80,80,10],[205,60,5],m.black);
 box(root,[80,18,50],[205,25,35],m.blue);const lamp=stage.knob(root,[205,15,35],10,'y');register('lamp',lamp,['press']);h.print(root,'LIGHT',[40,8],[205,15.8,55],'#dce6ea','y');
 const lampLed=cylinder(root,2.2,1,[228,15.4,35],red,'y');
 const atomizer=new THREE.Group();atomizer.position.set(416,-164,27.2);root.add(atomizer);
 const bulb=mesh(atomizer,new THREE.SphereGeometry(30,48,32),m.rubber);bulb.scale.z=.8;
 cylinder(atomizer,8,15,[-28,0,0],m.metal,'x');register('spray',bulb,['press']);
 h.cable(root,[[383,-164,27],[381,-35,32],[355,147,80],[309,112,238],[280,60,223]],m.rubber,2);
 h.print(root,'ATOMIZER',[65,9],[416,-212,.3],'#263d44');
 // Different circuits: latching bipolar differential commutator vs unipolar
 // RC-filtered guarded null source. There is no protocol-based scoring lock.
 box(root,[185,140,280],[60,-160,150],reversing?m.blue:m.black);
 for(const x of [-10,130])for(const y of [-210,-110])cylinder(root,7,10,[x,y,5],m.rubber);
 const meterTex=texture(1000,650,()=>{});panel(root,[163,106],[60,-230.3,217],meterTex,'y');
 const voltageCoarse=stage.knob(root,[16,-244,125],18,'y'),voltageFine=stage.knob(root,[107,-244,125],reversing?12:17,'y');
 register('voltage:coarse',voltageCoarse,['turn']);register('voltage:fine',voltageFine,['turn']);
 for(const x of [16,107])cylinder(root,5,12,[x,-236,125],m.steel,'y');
 h.print(root,a.coarse+' V/rev',[65,10],[16,-230.5,97],'#edf0e4','y');h.print(root,a.fine+' V/rev',[65,10],[107,-230.5,97],'#edf0e4','y');
 let lever=null,field=null;
 if(reversing){
  const assembly=new THREE.Group();assembly.position.set(60,-246,53);root.add(assembly);
  box(assembly,[100,10,30],[0,2,0],m.metal);cylinder(assembly,6,14,[0,-4,0],m.black,'y');
  lever=new THREE.Group();assembly.add(lever);box(lever,[7,7,30],[0,-12,15],m.steel);cylinder(lever,8,10,[0,-12,31],red,'y');
  for(const sign of [-1,1])box(assembly,[6,8,8],[sign*(31*Math.sin(.65)+11),-12,31*Math.cos(.65)],m.black);
  for(const x of [17,103])cylinder(root,3,9,[x,-234.5,53],m.steel,'y');
  register('polarity',assembly,['press']);h.print(root,'REVERSE  +/-  (0.12 s)',[153,10],[60,-230.5,20],'#edf0e4','y');
 }else{
  cylinder(root,5,15,[60,-237.5,54],m.steel,'y');
  field=stage.knob(root,[60,-246,54],15,'y');register('field',field,['press']);
  h.print(root,'FIELD / GROUND',[150,11],[60,-230.5,22],'#edf0e4','y');
 }
 h.cable(root,[[12,-90,140],[0,5,30],[82,160,25],[230,168,35],[315,40,213]],red,2);
 h.cable(root,[[108,-90,140],[122,50,22],[165,142,22],[342,146,45],[315,80,213]],m.rubber,2);
 if(!reversing)h.cable(root,[[136,-90,40],[150,100,18],[276,126,175],[314,79,183]],green,1.6);
 // Microscope plus a real synchronous differential-voltmeter / stopwatch strip.
 box(root,[278,58,340],[590,-89,207],m.black);box(root,[135,110,10],[590,-65,5],m.black);box(root,[40,25,35],[590,-65,28],m.metal);
 const viewTex=texture(OPTICS.pixels,OPTICS.pixels,()=>{});panel(root,[240,240],[590,-118.3,247],viewTex,'y');
 const stripTex=texture(1440,330,()=>{});panel(root,[244,56],[590,-118.4,90],stripTex,'y');
 for(const x of [524,657])cylinder(root,3,10,[x,-123,49],m.steel,'y');
 const start=stage.knob(root,[524,-130,49],8,'y'),reset=stage.knob(root,[657,-130,49],8,'y');register('timer:start',start,['press']);register('timer:reset',reset,['press']);
 h.print(root,'START / STOP',[54,8],[486,-118.6,49],'#d5dfd4','y');h.print(root,'RESET',[45,8],[698,-118.6,49],'#d5dfd4','y');
 const k=knownReadings(s),calibration=texture(1000,1300,c=>{
  c.fillStyle='#e5e8dc';c.fillRect(0,0,1000,1300);c.fillStyle='#243d43';c.textAlign='left';c.font='bold 59px sans-serif';c.fillText('CALIBRATION',62,90);c.font='55px sans-serif';
  [`d = ${(k.gap*1000).toFixed(3)} mm`,`rho = ${k.oilDensity.toFixed(1)} kg/m³`,`T = ${k.temperature.toFixed(1)} K`,`p = ${(k.pressure/1000).toFixed(2)} kPa`,`eta = ${(viscosity(k.temperature)*1e6).toFixed(3)}`,`          uPa s`,`b = 8.20e-3 Pa m`,`g = 9.80665 m/s²`,`ruler: 0.10 mm/div`,`focus: +/-250 um`,`stage: +/-500 um`].forEach((v,i)=>c.fillText(v,52,203+i*92));
 });
 box(root,[158,14,212],[810,-109,193],ivory);panel(root,[150,195],[810,-116.2,193],calibration,'y');box(root,[95,90,10],[810,-87,5],m.black);box(root,[18,16,90],[810,-98,50],m.metal);
 const gaussian=texture(128,128,c=>{const d=c.createImageData(128,128);for(let y=0;y<128;y++)for(let x=0;x<128;x++){const i=(y*128+x)*4,r2=((x-63.5)/16)**2+((y-63.5)/16)**2;d.data[i]=d.data[i+1]=d.data[i+2]=255;d.data[i+3]=Math.round(255*Math.exp(-r2/2));}c.putImageData(d,0,0);});
 let previousView='',previousReadings='';
 function update(){
  micro.position.z=s.stage*1000;moving.position.y=s.focus*1000;
  h.spin(coarse,-s.focus/.00005*2*Math.PI);h.spin(fine,-s.focus/.000005*2*Math.PI);h.spin(stageKnob,-s.stage/.0001*2*Math.PI);
  h.spin(voltageCoarse,-s.bias/a.coarse*2*Math.PI);h.spin(voltageFine,-s.bias/a.fine*2*Math.PI);h.spin(lamp,s.lamp?Math.PI/2:0);
  if(lever)lever.rotation.y=(s.switchPosition-.5)*1.3;if(field)h.spin(field,s.biasEnabled?Math.PI/2:0);
  bulb.scale.z=.8-.12*s.compression;bulb.position.z=-3.6*s.compression;lampLed.material=s.lamp?green:red;
  const vk=[s.time,s.lamp,s.focus,s.stage,s.serial].join();
  if(viewTex&&vk!==previousView){previousView=vk;drawMicroscope(viewTex,gaussian,s,!reversing);}
  const V=read.voltage(),clock=read.clock(),mk=[V,clock,s.bias,s.contactPolarity,s.biasEnabled,s.timerRunning,s.focus,s.stage].join();
  if(meterTex&&mk!==previousReadings){
   previousReadings=mk;const c=meterTex.canvas.getContext('2d');c.fillStyle=reversing?'#e2eadb':'#d6e7df';c.fillRect(0,0,1000,650);c.fillStyle='#193d37';c.textAlign='center';
   c.font='bold 40px sans-serif';c.fillText(a.title,500,68);c.font='105px monospace';c.fillText((V>=0?'+':'')+V.toFixed(reversing?1:2)+' V',500,220);
   c.font='42px monospace';c.fillText('SET '+read.bias().toFixed(reversing?1:2)+' V',500,333);c.font='36px sans-serif';
   c.fillText(reversing?'LATCHED +/-   NO NEUTRAL':(s.biasEnabled?'FIELD   (FILTERED)':'GROUNDED ELECTRODES'),500,432);
   c.fillText(`${a.minV} - ${a.maxV} V   /   ${reversing?'20 MOhm':'120 MOhm + 1 nF'}`,500,521);
   c.font='32px sans-serif';c.fillText('U = V(lower) - V(upper)',500,605);meterTex.texture.needsUpdate=true;
   const d=stripTex.canvas.getContext('2d');d.fillStyle='#d1dfce';d.fillRect(0,0,1440,330);d.fillStyle='#183c32';d.textAlign='center';d.font='70px monospace';
   d.fillText(clock.toFixed(2)+' s',370,110);d.fillText((V>=0?'+':'')+V.toFixed(reversing?1:2)+' V',1060,110);
   d.font='33px sans-serif';d.fillText(s.timerRunning?'STOPWATCH RUNNING':'STOPWATCH STOPPED',370,175);d.fillText('PLATE VOLTAGE',1060,175);
   d.font='30px sans-serif';d.fillText(reversing?'0.10 mm / div   |   equal-magnitude reversal':'0.10 mm / div   |   null fiducials: 20 um',720,234);
   d.font='28px monospace';d.fillText(`FOCUS ${(s.focus*1e6).toFixed(1)} um   /   STAGE ${(s.stage*1e6).toFixed(1)} um`,720,296);stripTex.texture.needsUpdate=true;
  }
 }
 return {...stage,render(view){update();stage.render(view);},microscopeCanvas:()=>viewTex?.canvas};
}

function drawMicroscope(viewTex,gaussian,s,nullReticle){
 const c=viewTex.canvas.getContext('2d'),p=OPTICS.pixels,scale=p/OPTICS.field;
 c.fillStyle='#142024';c.fillRect(0,0,p,p);c.save();c.beginPath();c.arc(p/2,p/2,p*.485,0,2*Math.PI);c.clip();
 c.fillStyle=s.lamp?'#060d0f':'#010304';c.fillRect(0,0,p,p);
 if(s.lamp){const top=p/2-(s.gap/2-s.stage)*scale,bottom=p/2+(s.gap/2+s.stage)*scale;c.fillStyle='#5d6256';c.fillRect(0,0,p,Math.max(0,top));c.fillRect(0,bottom,p,Math.max(0,p-bottom));}
 c.strokeStyle='#3f5655';c.fillStyle='#9cafab';c.textAlign='left';c.font='23px sans-serif';
 for(let n=-11;n<=11;n++){const y=p/2+n*50;c.lineWidth=n%5===0?2:1;c.beginPath();c.moveTo(45,y);c.lineTo(p-45,y);c.stroke();if(n%5===0)c.fillText((-n*.1).toFixed(1),p/2+9,y-8);}
 c.beginPath();c.moveTo(p/2,25);c.lineTo(p/2,p-25);c.stroke();
 if(nullReticle){c.strokeStyle='#a0a989';c.lineWidth=1.4;for(let n=-5;n<=5;n++){c.beginPath();c.moveTo(570,p/2+n*10);c.lineTo(596,p/2+n*10);c.stroke();}}
 c.globalCompositeOperation='lighter';for(const d of opticalSpots(s)){const size=Math.max(3,d.sigma*8);c.globalAlpha=Math.min(1,d.peak/220);c.drawImage(gaussian.canvas,d.u-size/2,d.v-size/2,size,size);}
 c.globalAlpha=1;c.globalCompositeOperation='source-over';c.restore();viewTex.texture.needsUpdate=true;
}
