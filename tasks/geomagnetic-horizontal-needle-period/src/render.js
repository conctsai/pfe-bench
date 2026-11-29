import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,layout} from './geometry.js';
import {rad,meterReading,coilConstantUT} from './physics.js';
const TAU=2*Math.PI;
const close=(target,zoom,vertical=78,horizontal=0)=>({horizontal,vertical,zoom,target:[...target]});
export const coilView=s=>close(layout(s).coilCenter,2.15,37,62);
export const compassView=s=>close([layout(s).coilCenter[0],layout(s).coilCenter[1],layout(s).compassZ+7],4.3,77,60);
export const meterView=s=>{const p=layout(s).angleFace;return close([p[0]+22,p[1],p[2]],5.5,82);};
export const currentView=s=>{const p=layout(s).currentFace;return close([p[0],p[1]-52,p[2]],3.2);};
export const calibrationView=s=>close(layout(s).plaque,6.2,83);

export function makeRenderer(canvas,state,renderSize,read=meterReading.bind(null,state)) {
 const stage=createStage(canvas,{renderSize});
 const {root,materials:m,box,cylinder,ring,mesh,texture,panel}=stage;
 const h=hardware(stage),L=layout(state),module=state.variant==='module';
 const navy=stage.mat('#174f60',.42,.4),cream=stage.mat('#e8e5d5',.12,.68);
 const copper=stage.mat('#b96832',.72,.3),red=stage.mat('#bd3932',.25,.45);
 const brass=stage.mat('#b69651',.65,.35),blue=stage.mat('#2465a0',.32,.45);
 const displays=[],updates=[];
 const label=(text,size,pos,color='#233f49')=>h.print(root,text,size,pos,color);
 box(root,G.table.size,G.table.center,m.bench);
 box(root,[1000,14,34],[580,323,-9],m.black);
 function enclosure(spec,color) {
  h.housing(root,spec.size,spec.center,color,9);
  // Extend the stock feet to the tabletop for the two bench enclosure heights.
  const footBottom=spec.center[2]-spec.size[2]/2-6;
  if(footBottom>0)for(const x of [-1,1])for(const y of [-1,1])
   cylinder(root,7,footBottom,[spec.center[0]+x*(spec.size[0]/2-12),
    spec.center[1]+y*(spec.size[1]/2-12),footBottom/2],m.rubber);
  const top=spec.center[2]+spec.size[2]/2;
  box(root,[spec.size[0]-5,spec.size[1]-5,1.2],[spec.center[0],spec.center[1],top+.6],cream);
  for(const x of [-1,1])for(const y of [-1,1])
   stage.bolt(root,[spec.center[0]+x*(spec.size[0]/2-13),spec.center[1]+y*(spec.size[1]/2-13),top+1.5]);
 }
 enclosure(L.base,module?navy:m.black);
 if(L.source)enclosure(L.source,navy);
 label(L.title,[module?280:234,11],[L.base.center[0],L.base.center[1]+L.base.size[1]/2-18,L.base.center[2]+L.base.size[2]/2+1.3]);
 label('SET 0–0.60 A  /  METER ±1 A',[222,8],module?[751,-142,113.4]:[790,-124,93.4]);
 if(module)for(const x of [298,850]) {
  box(root,[8,220,11],[x,20,120],m.black);
  for(const y of [-90,130])cylinder(root,7,13,[x,y,119],m.metal);
 }
 // Readouts are textured physical panels, not screen-space overlays.
 function display(pos,w,hh,draw) {
  box(root,[w+8,hh+8,4],[pos[0],pos[1],pos[2]],m.black);
  const tex=texture(1024,Math.round(1024*hh/w),()=>{});
  const face=panel(root,[w,hh],[pos[0],pos[1],pos[2]+2.5],tex);
  if(face)face.castShadow=false;
  if(tex)displays.push({tex,draw,last:null});
 }
 const signed=(v,n)=>(v<0?'−':'+')+Math.abs(v).toFixed(n);
 function screen(c,title,value,footer) {
  const w=c.canvas.width,hh=c.canvas.height;
  c.fillStyle='#cbdcc2';c.fillRect(0,0,w,hh);
  c.fillStyle='#16382f';c.textBaseline='middle';c.textAlign='left';
  c.font=`600 ${hh*.13}px sans-serif`;c.fillText(title,w*.035,hh*.13);
  c.font=`600 ${hh*.50}px monospace`;c.textAlign='right';c.fillText(value,w*.96,hh*.51,w*.93);
  c.font=`${hh*.13}px sans-serif`;c.textAlign='left';c.fillText(footer,w*.035,hh*.88,w*.94);
 }
 display(L.currentFace,module?186:216,60,(c,r)=>screen(c,'I  /  COIL CURRENT',signed(r.currentA,4)+' A',
  `${r.power?'OUTPUT ON':'OUTPUT OFF'}  |  ${r.polarity>0?'FORWARD +':'REVERSE −'}  |  0.0001 A`));
 display(L.angleFace,module?190:178,54,(c,r)=>screen(c,'θ  /  OPTICAL ANGLE',signed(r.angleDeg,1)+'°',
  `AZ ${signed(r.azimuthDeg,1)}°  |  ${r.stable?'STABLE':'SETTLING'}  |  0.1°`));
 const p=L.plaque;
 box(root,[module?201:233,38,1],[p[0],p[1],p[2]-.7],brass);
 const plate=texture(1200,195,c=>{
  c.fillStyle='#d3ba7b';c.fillRect(0,0,1200,195);c.fillStyle='#20353e';
  c.textAlign='center';c.textBaseline='middle';c.font='bold 36px sans-serif';
  c.fillText(module?'PAIR  •  HELMHOLTZ':'SINGLE CIRCULAR WINDING',600,35);
  c.font='32px sans-serif';c.fillText(`N = ${L.turns}${module?' each':''}   R = ${(L.radiusM*1000).toFixed(1)} mm${module?'   d = 110.0 mm':''}`,600,95);
  c.fillText(`Bcoil / I = ${coilConstantUT(state.variant).toFixed(2)} μT/A   •   ±0.3%`,600,151);
 });
 const plateFace=panel(root,[module?201:233,38],[p[0],p[1],p[2]],plate);
 if(plateFace)plateFace.castShadow=false;
 function dial(id,pos,r,pitch,unit) {
  const dialTex=texture(512,512,c=>{
   c.clearRect(0,0,512,512);c.strokeStyle='#2b454b';c.fillStyle='#2b454b';c.textAlign='center';c.textBaseline='middle';
   for(let i=0;i<50;i++) {
    const a=i/50*TAU-Math.PI/2,major=i%5===0,rr=major?177:193;
    c.lineWidth=major?3:1.5;c.beginPath();c.moveTo(256+rr*Math.cos(a),256+rr*Math.sin(a));
    c.lineTo(256+211*Math.cos(a),256+211*Math.sin(a));c.stroke();
    if(major){c.font='26px sans-serif';c.fillText(String(i/5),256+236*Math.cos(a),256+236*Math.sin(a));}
   }
  });
  const support=id==='current'?(L.source??L.base):L.base;
  const faceZ=support.center[2]+support.size[2]/2+1.6;
  const face=panel(root,[r*3.15,r*3.15],[pos[0],pos[1],faceZ],dialTex);
  if(face){face.material.transparent=true;face.castShadow=false;face.userData.ignoreRay=true;}
  ring(root,r,r+2,2,[pos[0],pos[1],pos[2]-5],m.metal,'z');
  const k=h.dialKnob(root,pos,r);stage.register(id,k,['turn']);
  label(id==='current'?'CURRENT':'AZIMUTH',[r*3,7],[pos[0],pos[1]+r*(id==='current'?-1.9:1.9),faceZ]);
  label(id==='azimuth'?`${pitch} ${unit}/rev · ±${G.azimuthMaxDeg}°`:`${pitch} ${unit}/rev ↻`,
   [r*4,6],[pos[0],pos[1]-r*(id==='current'?2.36:2.0),faceZ]);
  updates.push(()=>h.spin(k,Math.PI/2-TAU*state.winding[id]));
  return k;
 }
 const currentKnob=dial('current',L.controls.current,21,'0.05','A');
 const azimuthKnob=dial('azimuth',L.controls.azimuth,16,'4','°');
 function button(id,color,text) {
  const pos=L.controls[id];cylinder(root,12,3,[pos[0],pos[1],pos[2]-3],m.metal);
  const cap=cylinder(root,9,5,[pos[0],pos[1],pos[2]+1],color);
  stage.register(id,cap,['press']);label(text,[57,7],[pos[0],pos[1]-22,pos[2]-3.8]);
 }
 button('power',red,'OUTPUT');button('reverse',blue,'+ / −');
 const lamp=stage.mat('#30433a',.1,.35);
 cylinder(root,3,2,[L.controls.power[0]+18,L.controls.power[1],L.controls.power[2]-2],lamp);
 updates.push(()=>{lamp.color.set(state.power?'#6abf56':'#30433a');lamp.emissive.set(state.power?'#244417':'#000000');});

 // Rotating nonmagnetic cradle. Mean winding radius is the calibrated radius.
 const [cx,cy,cz]=L.coilCenter,R=L.radiusM*1000;
 const top=L.base.center[2]+L.base.size[2]/2+1.2,tableTop=top+16;
 cylinder(root,module?90:74,6,[cx,cy,top+3],m.black);
 cylinder(root,12,10,[cx,cy,top+8],brass);
 const assembly=new THREE.Group();assembly.position.set(cx,cy,cz);root.add(assembly);
 cylinder(assembly,module?126:108,8,[0,0,top+12-cz],navy);
 ring(assembly,module?117:99,module?126:108,2,[0,0,top+16-cz],brass,'z');
 const coilXs=module?[-L.separationM*500,L.separationM*500]:[0];
 const width=L.turns*.7;
 for(const x of coilXs) {
  box(assembly,[width+9,32,14],[x,0,tableTop+7-cz],navy);
  ring(assembly,R-4.5,R-.35,width+2,[x,0,0],m.black,'x');
  for(const side of [-1,1])ring(assembly,R-5,R+3.5,2,[x+side*(width/2+2),0,0],brass,'x');
  for(let j=0;j<L.turns;j++) {
   const g=new THREE.TorusGeometry(R,.32,6,144);g.rotateY(Math.PI/2);
   mesh(assembly,g,copper,[x+(j-(L.turns-1)/2)*.7,0,0]);
  }
  for(const y of [-12,12])stage.bolt(assembly,[x,y,tableTop+14.5-cz],2.4);
 }
 if(module) {
  box(assembly,[L.separationM*1000+30,20,5],[0,0,tableTop+2.5-cz],m.black);
  h.print(assembly,'d = R = 110 mm',[103,8],[0,-28,tableTop+.3-cz],'#eadcaf');
 }
 h.print(assembly,'+I  →  +θ',[79,8],[0,-(module?104:90),tableTop+1.2-cz],'#f2e4bd');
 updates.push(()=>{assembly.rotation.z=-rad(state.azimuthDeg);});
 // The compass column places the pivot at the exact coil center.
 const bowlBottom=cz-16;
 // The single-coil column starts above the inner bottom of the winding, not through it.
 const columnBottom=module?tableTop:cz-R+7;
 if(!module)cylinder(assembly,6,columnBottom-(tableTop+14),
  [0,0,(columnBottom+tableTop+14)/2-cz],brass);
 cylinder(assembly,12,bowlBottom-columnBottom,[0,0,(bowlBottom+columnBottom)/2-cz],brass);
 cylinder(assembly,23,5,[0,0,bowlBottom-2.5-cz],m.black);
 // Fixed binding posts and flexible rotary connections are separate from controls.
 const sourceX=module?644:674,inX=module?615:559;
 const faceZ=module?113.4:93.4,inZ=top+1;
 for(const [j,color] of [[0,red],[1,m.rubber]]) {
  const y=module?48-j*34:26-j*35;
  const a=h.terminal(root,[sourceX,y,faceZ],color);
  const b=h.terminal(root,[inX,y-12,inZ],color);
  h.print(root,j?'−':'+',[12,7],[sourceX,y+15,faceZ+.1]);
  h.cable(root,[a,[sourceX-14,y-22,faceZ+25],[inX+22,y-36,inZ+22],b],color,1.7);
  const x=coilXs[j===0?0:coilXs.length-1];
  h.cable(assembly,[[x+(j?width/2:-width/2),0,-R],
   [x+(j?17:-17),-14,tableTop+10-cz],[j?24:-24,-18,tableTop+2-cz]],color,1.2);
 }
 if(module)h.cable(assembly,[[-55+width/2,0,-R],[-38,20,tableTop+9-cz],
  [38,20,tableTop+9-cz],[55-width/2,0,-R]],red,1.2);

 // Compass bowl and horizontal optical needle encoder, carried by the cradle.
 const cr=L.compassRadius;
 cylinder(assembly,cr+3,13,[0,0,-9.5],m.black);
 ring(assembly,cr-3,cr+3,5,[0,0,-3],brass,'z');
 cylinder(assembly,cr-3,2,[0,0,-4],cream);
 const scale=texture(1024,1024,c=>{
  c.clearRect(0,0,1024,1024);c.fillStyle='#f4edd6';
  c.beginPath();c.arc(512,512,507,0,TAU);c.fill();
  c.strokeStyle='#314c54';c.fillStyle='#243e48';c.textAlign='center';c.textBaseline='middle';
  for(let d=-180;d<180;d++) {
   const a=rad(d),major=d%10===0,r0=major?437:d%5===0?451:468;
   c.lineWidth=major?3:1.2;c.beginPath();
   c.moveTo(512+r0*Math.sin(a),512-r0*Math.cos(a));
   c.lineTo(512+491*Math.sin(a),512-491*Math.cos(a));c.stroke();
   if(d%30===0) {
    c.font='bold 33px sans-serif';
    const text=d===-180?'±180':d>0?'+'+d:String(d);
    c.fillText(text,512+386*Math.sin(a),512-386*Math.cos(a));
   }
  }
  c.strokeStyle='#8b9b94';c.lineWidth=2;c.setLineDash([6,7]);
  c.beginPath();c.moveTo(205,512);c.lineTo(819,512);c.moveTo(512,205);c.lineTo(512,819);c.stroke();c.setLineDash([]);
  c.fillStyle='#b13631';c.font='bold 40px sans-serif';c.fillText('N',512,235);
  c.fillStyle='#244958';c.fillText('S',512,790);
  c.font='24px sans-serif';c.fillText('NONMAGNETIC POINTER',512,627);c.fillText('14 mm DIPOLE / OPTICAL',512,665);
 });
 const scaleFace=panel(assembly,[2*(cr-3),2*(cr-3)],[0,0,-2.7],scale);
 if(scaleFace){scaleFace.material.transparent=true;scaleFace.castShadow=false;scaleFace.userData.ignoreRay=true;}
 const needle=new THREE.Group();assembly.add(needle);
 const length=cr*.72;
 function needleHalf(sign,material) {
  const shape=new THREE.Shape();shape.moveTo(0,sign*length);shape.lineTo(3.5,-sign*3);shape.lineTo(-3.5,-sign*3);shape.closePath();
  const g=new THREE.ExtrudeGeometry(shape,{depth:.8,bevelEnabled:false});g.translate(0,0,-.4);
  mesh(needle,g,material);
 }
 needleHalf(1,red);needleHalf(-1,m.white);
 // The long arrow is light nonmagnetic foil; only the central 14 mm bar is magnetic.
 box(needle,[3,14,1.4],[0,0,.8],m.steel);
 cylinder(needle,4,3,[0,0,1],brass);cylinder(needle,1.6,1,[0,0,3],red);
 const glass=stage.mat('#c4e2e9',.05,.15);glass.transparent=true;glass.opacity=.1;glass.depthWrite=false;
 const lid=cylinder(assembly,cr-3,.8,[0,0,7],glass);lid.castShadow=false;
 for(const a of [45,135,225,315])stage.bolt(assembly,[(cr)*Math.sin(rad(a)),cr*Math.cos(rad(a)),.3],1.8);
 updates.push(()=>{needle.rotation.z=-rad(state.needleAngleDeg);});

 // Analytic full-rotation envelopes, using the dimensions of the meshes above.
 const clearances={
  pointer_to_scale:(-.4)-(-2.7), pivot_to_lid:(7-.4)-(3+.5),
  pointer_to_rim:(cr-3)-length,
  bowl_to_coil:(R-5)-Math.hypot(cr+3,16),
  column_to_coil:module?L.separationM*500-(width/2+3)-12:(R-5)-Math.hypot(cz-columnBottom,12),
  cradle_to_bearing:(top+12-4)-(top+3+3)
 };
 let maxPenetration=0;
 function sync() {
  for(const update of updates)update();
  const r=read(),key=JSON.stringify(r);
  for(const d of displays)if(d.last!==key){d.draw(d.tex.canvas.getContext('2d'),r);d.tex.texture.needsUpdate=true;d.last=key;}
  for(const [id,k] of [['current',currentKnob],['azimuth',azimuthKnob]]) {
   const ringTop=k.position.z-4,knobBottom=k.position.z-3.5;
   clearances[id+'_knob_collar']=knobBottom-ringTop;
  }
  maxPenetration=Math.max(maxPenetration,...Object.values(clearances).map(gap=>-gap),0);
 }
 const baseRender=stage.render;
 sync();
 return {...stage,render(view){sync();baseRender(view);},audit(){return {
  max_recorded_penetration:maxPenetration,clearances_mm:{...clearances},
  scope:'Analytic mm envelopes: knobs/collars, pointer/dial/lid/rim, bowl and column versus coil, cradle/bearing. '+
   'Not a general collision engine; designed clamps, pivot joints, wiring contacts and fixed fasteners are excluded.'
 };}};
}
