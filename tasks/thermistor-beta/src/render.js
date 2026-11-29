import {THREE, createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G} from './geometry.js';
import {LEAD, LEAD_PATHS} from './lead.js';
import {addConditioner} from './conditioning-render.js';
import {WELL_BODY} from './well-geometry.js';
export {rtdCertificateView,terminationView} from './conditioning-render.js';
import {METER_SCALES, meterReadings, scaleAngle} from './readings.js';

// All dimensions in mm. Both variants use identical instrument positions.
const M = {x:780, z:116.6, bridgeY:68, tempY:-130};
export function meterView(state) {
 return {horizontal:0, vertical:78, zoom:1.5, target:[M.x,-30,105]};
}
export function bridgeView(state) {
 return {horizontal:0, vertical:86, zoom:2.85, target:[M.x,68,118]};
}
export function thermometerView(state) {
 return {horizontal:0, vertical:86, zoom:4.1, target:[M.x,-130,118]};
}
export function bathView(state) {
 return {horizontal:24, vertical:35, zoom:2.15, target:[345,40,155]};
}
export function shuntView(state) {
 return {horizontal:0, vertical:72, zoom:4, target:[330,34,315]};
}
export function circuitView(state) {
 return {horizontal:0, vertical:86, zoom:3.1, target:[382,-236,4]};
}
export function bridgePlateView(state) {
 return {horizontal:0, vertical:10, zoom:3.2, target:[780,-212,64]};
}
export function harnessView(state) {
 return {horizontal:12, vertical:60, zoom:3.1, target:[535,85,145]};
}
export function wellView() {
 return {horizontal:0,vertical:8,zoom:28,target:[331,40,123]};
}
export function wellSideView() {
 return {horizontal:65,vertical:8,zoom:28,target:[331,40,123]};
}
export function wellSupportView() {
 return {horizontal:0,vertical:6,zoom:10,target:[335,40,278]};
}
export function wellHeadView() {
 return {horizontal:0,vertical:8,zoom:4.5,target:[330,-10,297]};
}

export function makeRenderer(canvas,state,renderSize) {
 const stage=createStage(canvas,{renderSize});
 const {root,materials:m,box,cylinder,ring,mesh,texture,panel,register}=stage;
 const h=hardware(stage), analog=state.variant==='analog';
 const navy=stage.mat('#244559',.45,.35);
 const cream=stage.mat('#ede9dc',.05,.72);
 const red=stage.mat('#b94230',.3,.4);
 const brass=stage.mat('#bfa166',.65,.3);
 const glass=stage.mat('#d3eff5',0,.16);
 Object.assign(glass,{transparent:true,opacity:.18,depthWrite:false,side:THREE.DoubleSide});
 const water=stage.mat('#7fc3ce',.05,.22);
 Object.assign(water,{transparent:true,opacity:.36,depthWrite:false});
 const green=stage.mat('#477768',.2,.5);
 const dynamics=[], needles=[];
 let maxPenetration=0;

 box(root,[1100,660,30],[565,20,-15],m.bench);
 // Front trim abuts, rather than overlaps, the bench top (no coplanar flicker).
 box(root,[1080,12,18],[565,-316,-9],navy);
 h.housing(root,[370,420,108],[780,0,60],navy,12);
 h.housing(root,[290,340,88],[330,25,50],cream,12);
 h.print(root,analog?'DRY BLOCK':'WATER BATH',[130,10],[330,-146.5,86],'#263e49','y');
 h.print(root,'WHEATSTONE BRIDGE',[280,16],[780,-211.5,88],'#edf0e9','y');
 h.print(root,`${G.sourceV.toFixed(3)} V DC    •    3 × ${(G.r0Ohm/1000).toFixed(3)} kΩ`,
  [320,13],[780,-211.5,61],'#edf0e9','y');
 h.print(root,'2-WIRE LOWER ARM    •    OUT: ARM − REF',
  [310,9],[780,-211.5,39],'#edf0e9','y');

 // Wiring, conditioner, output termination and thermometer certificate are
 // constructed together below, with their matching physical controls.

 // The arm joins the OUTSIDE of the guide ring, not the moving bore.
 // Name actual support meshes for independent swept-shaft ray tests.
 const support=(o,name,boxObstacle=false)=>{
  o.name='well-support-'+name;o.userData.wellSupport=true;
  if(boxObstacle)o.userData.wellBoxObstacle=true;return o;
 };
 support(cylinder(root,18,6,[465,140,97],m.black),'foot');
 support(cylinder(root,6,178,[465,140,189],m.steel),'post');
 support(box(root,[18,18,18],[465,140,278],m.black),'joint',true);
 support(box(root,[12,100,12],[465,90,278],m.metal),'crossarm',true);
 const a=WELL_BODY;
 support(box(root,[a.armRight-a.armLeft,a.armDepth,a.armHeight],
  [(a.armRight+a.armLeft)/2,a.armY,a.armZ],m.metal),'arm',true);
 support(ring(root,4.2,13,16,[330,40,278],m.black,'z'),'guide');
 for(const [i,p] of [[465,140,288],[336,46,287]].entries())
  support(stage.bolt(root,p,3),'bolt-'+i);
 support(ring(root,4.2,8,15,[330,40,270.5],m.black,'z'),'collar');
 support(ring(root,4.2,9,3,[330,40,262],brass,'z'),'lower-guide');

 if(analog) {
  // Real through-well: the sheath is not drawn through a solid block.
  const sh=new THREE.Shape();
  sh.moveTo(-100,-94);sh.lineTo(100,-94);sh.lineTo(100,94);
  sh.lineTo(-100,94);sh.closePath();
  const bore=4.5;
  const hole=new THREE.Path();hole.absarc(0,0,bore,0,Math.PI*2,true);
  sh.holes.push(hole);
  const geo=new THREE.ExtrudeGeometry(sh,{depth:95,bevelEnabled:false});
  mesh(root,geo,m.metal,[330,40,94]);
  ring(root,bore,18,2,[330,40,190],brass,'z');
  for(let i=0;i<7;i++) {
   box(root,[.8,184,.12],[250+i*27,40,189.1],m.steel);
  }
  // Front heat-sink fins do not obstruct the controls.
  for(let i=0;i<9;i++)
   box(root,[192,3,4],[330,-56,108+i*8],navy);
  h.print(root,'NTC',[38,9],[330,7,189.3]);
 } else {
  cylinder(root,98,6,[330,40,97],m.metal);
  ring(root,91,95,94,[330,40,147],glass,'z').userData.ignoreRay=true;
  ring(root,90.5,96,3,[330,40,194],m.steel,'z');
  ring(root,90.5,96,3,[330,40,101.5],m.steel,'z');
  cylinder(root,90,68,[330,40,135],water).userData.ignoreRay=true;
  // Level graduations are set by the inner area of the cylindrical vessel.
  const floorZ=101;
  for(const litres of [.5,1,1.5,2]) {
   const z=floorZ+litres*1e6/(Math.PI*91**2);
   box(root,[13,.5,.65],[330,-55.4,z],cream);
   h.print(root,String(litres),[17,6],[347,-55.6,z],'#243e47','y');
  }
  h.print(root,'L',[12,7],[347,-55.6,189],'#243e47','y');
 }

 // Multi-turn thermostat: pointer motion follows the actual winding.
 ring(root,23,27,2,[265,-105,95],m.metal,'z');
 const setKnob=h.dialKnob(root,[265,-105,100],21);
 register('set',setKnob,['turn']);
 h.print(root,'SET °C',[55,10],[265,-137,95]);
 const button=new THREE.Group();button.position.set(405,-105,95);root.add(button);
 cylinder(button,15,3,[0,0,0],m.metal);
 const heaterCap=cylinder(button,11.5,7,[0,0,5],red);
 register('heater',button,['press']);
 h.print(root,'HEATER',[57,10],[405,-137,95]);
 cylinder(root,4,2,[437,-105,95],m.black);
 const lampMat=stage.mat('#342d20',0,.4);
 cylinder(root,3,1.2,[437,-105,96.6],lampMat);

 function dynamicFace(size,pos,draw,axis='z') {
  const W=1536,H=Math.round(W*size[1]/size[0]);
  const tex=texture(W,H,(c)=>draw(c,W,H));
  panel(root,size,pos,tex,axis);
  let last='';
  dynamics.push(()=>{
   const key=[state.temperatureC,state.rtdTemperatureC,state.ptDepthMM,state.ptHigh,state.voltageMV,state.targetC,state.heater,state.shortClosed,state.ntcConnected,state.meterInput].join('/');
   if(tex&&key!==last) {
    const c=tex.canvas.getContext('2d');draw(c,W,H);
    tex.texture.needsUpdate=true;last=key;
   }
  });
 }
 box(root,[61,21,2],[332,-105,95],m.black);
 dynamicFace([56,16],[332,-105,96.1],(c,W,H)=>{
  c.fillStyle='#c5d0ad';c.fillRect(0,0,W,H);
  c.fillStyle='#27382e';c.font=`${H*.77}px monospace`;
  c.textAlign='center';c.textBaseline='middle';
  c.fillText(state.targetC.toFixed(1),W/2,H*.52);
 });

 const conditioning=addConditioner(stage,state,{cream,red,green},dynamicFace);

 // Dry bifilar winding. Its drawn centerlines also determine rho*L/A in lead.js.
 const spool=LEAD.spool;
 cylinder(root,44,6,[spool.x,spool.y,3],m.black);
 cylinder(root,7,96,[spool.x,spool.y,54],m.steel);
 cylinder(root,39,4,[spool.x,spool.y,101],cream);
 cylinder(root,31,86,[spool.x,spool.y,145],m.black);
 cylinder(root,39,4,[spool.x,spool.y,189],cream);
 h.print(root,'CuNi44',[52,10],[535,90,191.2]);
 h.print(root,'42 AWG',[52,8],[535,72,191.2]);
 h.terminal(root,[643,200,114],red);
 h.terminal(root,[673,200,114],m.black);
 for(const [i,points] of LEAD_PATHS.entries()) {
  const path=new THREE.CurvePath();
  for(let j=1;j<points.length;j++)path.add(new THREE.LineCurve3(
   new THREE.Vector3(...points[j-1]),new THREE.Vector3(...points[j])));
  mesh(root,new THREE.TubeGeometry(path,1400,1.25,8,false),i?m.rubber:red);
 }
 h.print(root,'2-WIRE',[43,7],[710,201,114.2],'#eee8d6');
 // Visible ventilation, fixings and rear supply connector.
 for(let i=0;i<10;i++) box(root,[1,25,3],[967,60+i*10,60],m.ink);
 cylinder(root,7,8,[946,205,120],m.black);
 h.cable(root,[[946,205,124],[982,235,92],[1020,240,12],
  [1050,175,4],[1080,165,4]],m.rubber,2.6);

 function bezel(size,center) {
  const [w,d]=size,[x,y]=center;
  box(root,[w+8,d+8,2],[x,y,115],m.black);
  box(root,[w+3,d+3,.8],[x,y,116],brass);
  box(root,[w,d,.4],[x,y,116.3],cream);
  for(const dx of [-w/2+5,w/2-5])
   for(const dy of [-d/2+5,d/2-5])
    stage.bolt(root,[x+dx,y+dy,117],1.5);
 }

 function dial({y,size,calibration,r,pivot,title,unit,get}) {
  bezel(size,[M.x,y]);
  const {min,max,minor,major}=calibration;
  const [w,d]=size,W=4096,H=Math.round(W*d/w),scale=W/w;
  const angle=v=>scaleAngle(v,calibration);
  const tex=texture(W,H,c=>{
   c.fillStyle='#f4efdf';c.fillRect(0,0,W,H);
   const X=x=>(x/w+.5)*W,Y=v=>(.5-v/d)*H;
   function line(x1,y1,x2,y2,width) {
    c.strokeStyle='#18272c';c.lineWidth=width*scale;
    c.beginPath();c.moveTo(X(x1),Y(y1));c.lineTo(X(x2),Y(y2));c.stroke();
   }
   function text(s,x,v,height,color='#18272c') {
    c.fillStyle=color;c.font=`${height*scale}px sans-serif`;
    c.textAlign='center';c.textBaseline='middle';c.fillText(s,X(x),Y(v));
   }
   c.strokeStyle='#28363b';c.lineWidth=.3*scale;c.beginPath();
   for(let i=0;i<=300;i++) {
    const a=angle(min+(max-min)*i/300),x=r*Math.cos(a),v=pivot+r*Math.sin(a);
    if(i)c.lineTo(X(x),Y(v));else c.moveTo(X(x),Y(v));
   }c.stroke();
   const n=Math.round((max-min)/minor);
   for(let i=0;i<=n;i++) {
    const v=min+i*minor,a=angle(v);
    const majorTick=Math.abs(v/major-Math.round(v/major))<1e-7;
    const medium=Math.abs(v/(major/5)-Math.round(v/(major/5)))<1e-7;
    const len=majorTick?9:medium?5:2.7;
    line(r*Math.cos(a),pivot+r*Math.sin(a),
     (r-len)*Math.cos(a),pivot+(r-len)*Math.sin(a),majorTick?.5:.22);
    if(majorTick) text(String(Math.round(v)),(r-18)*Math.cos(a),
     pivot+(r-18)*Math.sin(a),4.7);
   }
   // Keep the thermometer heading above, rather than on, its graduations.
   text(title,0,Math.max(d/2-13,pivot+r+7),6);
   text(unit,0,pivot+29,9);
   if(unit==='mV') text('DC   •   ±600 mV',0,-d/2+17,5);
  });
  panel(root,size,[M.x,y,M.z],tex);
  const group=new THREE.Group();group.position.set(M.x,y+pivot,118);
  root.add(group);
  const shape=new THREE.Shape();
  shape.moveTo(r-2,0);shape.lineTo(4,.5);shape.lineTo(-11,1.4);
  shape.lineTo(-11,-1.4);shape.lineTo(4,-.5);shape.closePath();
  const pointer=mesh(group,new THREE.ShapeGeometry(shape),red);
  pointer.castShadow=false;
  cylinder(root,4,1.8,[M.x,y+pivot,119],m.black);
  cylinder(root,2,1,[M.x,y+pivot,120.2],brass);
  needles.push({group,pointer,get,size,y});
 }

 if(analog) {
  dial({y:M.bridgeY,size:[340,245],calibration:METER_SCALES.mV,
   r:145,pivot:-65,title:'SELECTED INPUT',unit:'mV',get:()=>meterReadings(state).mV});
  dynamicFace([220,13],[M.x,177,116.8],(c,W,H)=>{
   c.fillStyle='#f4efdf';c.fillRect(0,0,W,H);c.fillStyle='#18272c';
   c.font=`${H*.7}px sans-serif`;c.textAlign='center';c.textBaseline='middle';
   c.fillText(state.meterInput==='diode'?'D1 JUNCTION':'BRIDGE OUTPUT',W/2,H*.5);
  });
  dial({y:M.tempY,size:[320,130],calibration:METER_SCALES.temperature,
   r:90,pivot:-38,title:'Pt100 RESISTANCE',unit:'Ω',get:()=>meterReadings(state).temperature});
 } else {
  function lcd(size,y,title,unit,get,signed=false) {
   bezel(size,[M.x,y]);
   dynamicFace(size,[M.x,y,M.z],(c,W,H)=>{
    c.fillStyle='#b9cbb3';c.fillRect(0,0,W,H);
    c.strokeStyle='#738975';c.lineWidth=H*.016;c.strokeRect(8,8,W-16,H-16);
    c.fillStyle='#263e34';c.textAlign='left';c.textBaseline='middle';
    c.font=`${H*.105}px sans-serif`;c.fillText(typeof title==='function'?title():title,W*.06,H*.17);
    const s=get().text;
    c.font=`${H*.38}px monospace`;c.textAlign='right';
    c.fillText(s,W*.78,H*.55,W*.71);
    c.font=`${H*.13}px sans-serif`;c.fillText(unit,W*.94,H*.58);
    c.textAlign='left';c.font=`${H*.075}px sans-serif`;
    c.fillText(signed?'DC   •   ±600 mV':`Pt100 INSERT   •   ${state.ptHigh?'2.00':'0.10'} mA`,W*.06,H*.88);
   });
  }
  lcd([340,245],M.bridgeY,()=>state.meterInput==='diode'?'D1 JUNCTION':'BRIDGE OUTPUT','mV',()=>meterReadings(state).mV,true);
  lcd([320,130],M.tempY,'Pt100 RESISTANCE','Ω',()=>meterReadings(state).temperature);
 }

 function update() {
  h.spin(setKnob,-2*Math.PI*(state.winding?.set??0));
  heaterCap.material=state.heater?red:m.black;
  maxPenetration=Math.max(maxPenetration,conditioning.update());
  lampMat.color.set(state.heater?'#efb648':'#342d20');
  lampMat.emissive.set(state.heater?'#704009':'#000000');
  dynamics.forEach(f=>f());
  for(const n of needles) {
   n.group.rotation.z=n.get().angle;
   n.group.updateWorldMatrix(true,true);
   // Record real needle bounds against the face and its perimeter.
   const b=new THREE.Box3().setFromObject(n.pointer);
   const [w,d]=n.size;
   maxPenetration=Math.max(maxPenetration,
    M.z-b.min.z,M.x-w/2-b.min.x,b.max.x-(M.x+w/2),
    n.y-d/2-b.min.y,b.max.y-(n.y+d/2),0);
  }
 }
 update();
 return {
  ...stage,
  render(view) {update();stage.render(view);},
  audit() {
   update();
   return {
    max_recorded_penetration:maxPenetration,
    scope:'Recorded Pt100 tip/seat, insertion-stop and actual shaft/head/support box clearance, analog needle bounds against faces/perimeters, and contact/selector cap bounds '
     +'against its housing face and actuator envelope. Rotary knob has a fixed circular envelope. '
     +'Excludes intentional fastener joints, pointer hubs, sliding switch barrel, '
     +'cable terminations and probe immersion; not a whole-scene collision audit.'
   };
  }
 };
}
