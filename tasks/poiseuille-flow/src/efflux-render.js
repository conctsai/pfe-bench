import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {E,EFFLUX_FRONT} from './efflux-geometry.js';
import {BASE_ML,MARKED_ML,profileVolumeML,profileLevelMM,profileRadiusMM,effluxReading} from './efflux-physics.js';
const TAU=2*Math.PI,L=E.layout;
const close=(target,zoom,vertical=75,horizontal=0)=>({target:[...target],zoom,vertical,horizontal});
export const effluxViews={
 overview:()=>structuredClone(EFFLUX_FRONT),
 tube:()=>close([525,100,178],2.65,4),
 marks:()=>close([480,100,242],5.4,1),
 receiver:()=>close([570,100,158],5.7,1),
 bath:()=>close([310,15,113],3.65,77),
 thermometer:()=>close([687,73,176],3.4,0),
 thermometer20:()=>close([672,73,147],6.2,0),
 timer:()=>close(L.timerScreen,4.1,77),
 controls:()=>close([851,-95,112],3.25,78),
 load:()=>close([144,30,64],2.95,48),
 density:()=>close([834,112,48],3.9,57),
 densityMark:()=>close([834,151,68],8,8),
 certificate:()=>close(L.certificate,3.8,79)
};
export function makeEffluxRenderer(canvas,state,renderSize,readDisplay) {
 const stage=createStage(canvas,{renderSize});
 const {root,materials:m,box,cylinder,ring,mesh,texture,panel}=stage,h=hardware(stage);
 const read=readDisplay??(()=>effluxReading(state));
 const cream=stage.mat('#ece7da',.04,.7),teal=stage.mat('#245b64',.4,.4);
 const blue=stage.mat('#337fb5',.2,.4),orange=stage.mat('#b97630',.2,.4),green=stage.mat('#358666',.1,.5);
 const glass=stage.mat('#c5e4e5',.02,.18);glass.transparent=true;glass.opacity=.24;glass.depthWrite=false;glass.side=THREE.DoubleSide;
 // Glass and liquid meet at exactly the same bore surface. A depth bias avoids
 // coincident-surface raster artifacts without shrinking either physical bore.
 glass.polygonOffset=true;glass.polygonOffsetFactor=-1;glass.polygonOffsetUnits=-2;
 const bathGlass=stage.mat('#d6eeed',.02,.12);bathGlass.transparent=true;bathGlass.opacity=.075;bathGlass.depthWrite=false;
 const water=stage.mat('#72c4d3',.01,.27);water.transparent=true;water.opacity=.04;water.depthWrite=false;
 const liquid=stage.mat('#248ab0',.02,.32);liquid.transparent=true;liquid.opacity=.82;
 const refLiquid=stage.mat('#248ab0',.02,.32),xLiquid=stage.mat('#be7b2c',.02,.32);
 for(const mat of [refLiquid,xLiquid]){mat.transparent=true;mat.opacity=.8;}
 const displays=[],vessels=[];
 box(root,E.table.size,E.table.center,m.bench);
 box(root,[1020,12,26],[530,289,-7],m.black);
 function label(text,size,pos,color='#263f47',axis='z'){return h.print(root,text,size,pos,color,axis);}
 function enclosure(spec,title) {
  h.housing(root,spec.size,spec.center,teal,8);
  const isolator=spec.center[2]-spec.size[2]/2-6;
  for(const dx of [-spec.size[0]/2+12,spec.size[0]/2-12])for(const dy of [-spec.size[1]/2+12,spec.size[1]/2-12])
   cylinder(root,7,isolator,[spec.center[0]+dx,spec.center[1]+dy,isolator/2],m.rubber);
  box(root,[spec.size[0]-5,spec.size[1]-5,1.5],[spec.center[0],spec.center[1],spec.faceZ-.25],cream);
  label(title,[spec.size[0]-22,9],[spec.center[0],spec.center[1]+spec.size[1]/2-7,spec.faceZ+.6]);
 }
 enclosure(L.controller,'THERMOSTATIC BATH');enclosure(L.timer,'OPTICAL EFFLUX TIMER');
 label('CH B: BATH   /   CH L: LIQUID',[155,7],[310,-105,109.8]);
 enclosure({center:L.loadDeck,size:[164,108,44],faceZ:51},'LOAD / RETURN');
 function display(pos,w,ht,draw) {
  box(root,[w+7,ht+7,3],[pos[0],pos[1],pos[2]-1.9],m.black);
  box(root,[w+2,ht+2,.8],[pos[0],pos[1],pos[2]-.6],m.metal);
  const tex=texture(1024,Math.round(1024*ht/w),()=>{});
  const face=panel(root,[w,ht],pos,tex);
  if(face){face.castShadow=false;face.material.polygonOffset=true;face.material.polygonOffsetFactor=-1;face.material.polygonOffsetUnits=-2;}
  if(tex)displays.push({tex,draw,last:null});
 }
 function lcd(c) {
  const w=c.canvas.width,ht=c.canvas.height;c.fillStyle='#d6e5d5';c.fillRect(0,0,w,ht);
  c.fillStyle='#1e3e37';c.textAlign='left';c.textBaseline='middle';return {w,ht};
 }
 display(L.bathScreen,151,79,(c,r)=>{
  const {w,ht}=lcd(c);c.font=`${ht*.13}px sans-serif`;
  c.fillText('CH B',w*.05,ht*.16);c.fillText('CH L',w*.05,ht*.46);
  c.textAlign='right';c.font=`600 ${ht*.23}px monospace`;
  c.fillText(`${r.bathC.toFixed(1)} °C`,w*.96,ht*.17);
  c.fillText(r.fluid?`${r.liquidC.toFixed(1)} °C`:'—',w*.96,ht*.47);
  c.textAlign='left';c.font=`${ht*.105}px monospace`;
  c.fillText(`SET ${r.bathSetC.toFixed(1)} °C  ${r.stable?'STABLE':'WAIT'}`,w*.04,ht*.74);
  c.fillText(`VAC ${r.vacuumKPa.toFixed(1)} kPa  /  DRAW ONLY`,w*.04,ht*.91);
 });
 const modes={empty:'EMPTY',purging:'RETURN / WASH',filling:'FILLING',loaded:'LOADED / DRAW',drawing:'ASPIRATING',ready:'VENT CLOSED',flow:'VENT OPEN'};
 const gates={none:'A → B',armed:'WAIT A',timing:'A → B  RUN',complete:'B PASSED / HOLD',limit:'TIMER LIMIT'};
 display(L.timerScreen,211,73,(c,r)=>{
  const {w,ht}=lcd(c);c.font=`600 ${ht*.12}px sans-serif`;
  c.fillText(`${r.fluid==='reference'?'REF':r.fluid==='sample'?'X':'EMPTY'}   |   ${r.gate==='none'?modes[r.mode]:gates[r.gate]}`,w*.035,ht*.13);
  c.font=`600 ${ht*.43}px monospace`;c.textAlign='right';c.fillText(r.elapsedS.toFixed(2),w*.80,ht*.51);
  c.font=`${ht*.20}px sans-serif`;c.fillText('s',w*.95,ht*.55);
  c.textAlign='left';c.font=`${ht*.115}px sans-serif`;
  c.fillText(r.gate==='none'?'0.01 s  /  TWO MARKS':r.temperatureOK?'ELECT 20.0 BAND / LOG OK':'ELECT 20.0 BAND / LOG FLAG',w*.035,ht*.85);
 });
 const knobs={};
 for(const [id,text] of [['bath','1 °C / rev'],['vacuum','1 kPa / rev']]) {
  const p=L.controls[id];ring(root,17,19,2,[p[0],p[1],113],m.metal,'z');
  knobs[id]=h.dialKnob(root,p,16);stage.register(id,knobs[id],['turn']);
  label(id==='bath'?'18—26 °C':'2—8 kPa',[68,7],[p[0],p[1]+28,109.8]);
  label(text,[71,7],[p[0],p[1]-28,109.8]);
 }
 for(const [id,text,color] of [['load-ref','LOAD REF',blue],['load-sample','LOAD X',orange],['draw','DRAW',blue],['start','VENT / START',green],['reset','RESET',orange]]) {
  const p=L.controls[id],face=id.startsWith('load')?51:109;
  cylinder(root,13,3,[p[0],p[1],face+3],m.metal);
  const cap=cylinder(root,10.5,5,p,color);stage.register(id,cap,['press']);
  label(text,[65,7],[p[0],p[1]-20,face+.7]);
 }
 // Transparent bath windows are optical media, not opaque camera-focus targets.
 // No controls are behind them; raycast control surfaces remain unpadded solids.
 const B=L.bath,[bx,by]=B.center,[bw,bd]=B.size;
 box(root,[bw,bd,24],[bx,by,12],teal);box(root,[bw-4,bd-4,8],[bx,by,28],m.metal);
 for(const x of [bx-bw/2+1.5,bx+bw/2-1.5]) {
  const pane=box(root,[3,bd,B.rimMM-B.floorMM],[x,by,(B.rimMM+B.floorMM)/2],bathGlass);pane.castShadow=false;pane.userData.ignoreRay=true;
 }
 for(const y of [by-bd/2+1.5,by+bd/2-1.5]) {
  const pane=box(root,[bw,3,B.rimMM-B.floorMM],[bx,y,(B.rimMM+B.floorMM)/2],bathGlass);pane.castShadow=false;pane.userData.ignoreRay=true;
  box(root,[bw+4,6,5],[bx,y,B.rimMM],m.metal);
 }
 for(const x of [bx-bw/2,bx+bw/2])box(root,[6,bd+4,5],[x,by,B.rimMM],m.metal);
 const bathWater=box(root,[bw-7,bd-7,B.waterMM-B.floorMM],[bx,by,(B.waterMM+B.floorMM)/2],water);bathWater.castShadow=false;bathWater.userData.ignoreRay=true;
 // A rear diffuser improves contrast, without becoming a false enlarged tube.
 box(root,[bw-12,3,243],[bx,by+bd/2-4,157],cream);
 label('OSTWALD  /  A → B',[150,10],[bx,by-bd/2-1,19],'#e2eeeb','y');
 for(const x of [431,691]){box(root,[28,34,6],[x,216,3],m.black);cylinder(root,4,314,[x,216,163],m.metal);}
 box(root,[268,12,8],[561,216,320],m.metal);
 for(const x of [480,570]) {
  box(root,[8,112,5],[x,160,315],m.metal);
  box(root,[5,12,14],[x,x===480?111:112,308],m.metal);
  ring(root,x===480?3.3:4.3,x===480?5.5:6.5,6,[x,100,301],m.rubber,'z');
 }
 function lathe(profile,closed) {
  const points=profile.map(([z,r])=>new THREE.Vector2(r,z));
  if(closed){points.unshift(new THREE.Vector2(0,profile[0][0]));points.push(new THREE.Vector2(0,profile.at(-1)[0]));}
  return new THREE.LatheGeometry(points,48).rotateX(Math.PI/2);
 }
 function vessel(profile,pos,wall,mat=liquid) {
  const wallProfile=[...profile.map(([z,r])=>[z,r+wall]),...[...profile].reverse(),[profile[0][0],profile[0][1]+wall]];
  const body=mesh(root,lathe(wallProfile,false),glass,[pos[0],pos[1],0]);body.castShadow=false;
  const fluid=mesh(root,lathe([[profile[0][0],0],[profile[0][0]+.001,0]],true),mat,[pos[0],pos[1],0]);fluid.castShadow=false;
  const v={body,fluid,profile,pos,last:-1,level:profile[0][0],volume:0};
  v.update=ml=>{
   v.volume=ml;v.level=profileLevelMM(profile,ml);fluid.visible=ml>1e-9;
   if(!fluid.visible||Math.abs(v.level-v.last)<1e-8)return;
   const cut=profile.filter(([z])=>z<=v.level);
   if(cut.at(-1)?.[0]!==v.level)cut.push([v.level,profileRadiusMM(profile,v.level)]);
   fluid.geometry.dispose();fluid.geometry=lathe(cut,true);v.last=v.level;
  };
  vessels.push(v);return v;
 }
 const upper=vessel(E.upperProfile,L.upper,1.2),receiver=vessel(E.receiverProfile,L.receiver,1.2);
 class UCurve extends THREE.Curve {
  getPoint(t,target=new THREE.Vector3()) {
   const s=t*E.uBend.lengthMM,a=10*Math.PI;
   if(s<a){const v=Math.PI+s/20;return target.set(500+20*Math.cos(v),100,70+20*Math.sin(v));}
   if(s<a+50)return target.set(500+s-a,100,50);
   const v=1.5*Math.PI+(s-a-50)/20;return target.set(550+20*Math.cos(v),100,70+20*Math.sin(v));
  }
 }
 const bendCurve=new UCurve();
 const bendGlass=mesh(root,new THREE.TubeGeometry(bendCurve,96,E.uBend.outerMM,24,false),glass);bendGlass.castShadow=false;
 const bendFluid=mesh(root,new THREE.TubeGeometry(bendCurve,96,E.uBend.radiusMM,24,false),liquid);bendFluid.castShadow=false;
 let lastBase=-1;
 for(const [name,z] of [['A',E.marks.upperMM],['B',E.marks.lowerMM]]) {
  ring(root,3.21,3.44,.5,[480,100,z],m.ink,'z');
  box(root,[8,.4,.45],[488,96.6,z],m.ink);
  box(root,[8,.8,8],[496,97,z+3],cream);
  label(name,[6,6],[496,96.5,z+3],'#172e39','y');
  box(root,[5,5,4],[486,105,z],m.black);
  h.cable(root,[[488,106,z],[502,116,z],[608,204,z-8],[735,205,73],[749,-12,99]],m.rubber,.65);
 }
 // Density bottle: its actual inner profile contains exactly 10.000 mL at the line.
 box(root,[212,146,24],[834,127,16],teal);
 for(const x of [744,924])for(const y of [67,187])cylinder(root,6,4,[x,y,2],m.rubber);
 box(root,[206,140,1],[834,127,28.5],cream);
 cylinder(root,9,4,[834,151,30],m.metal);cylinder(root,43,4,[834,151,33],m.steel);
 const dp=E.density.profile.map(([z,r])=>[z+L.densityBottle[2],r]);
 cylinder(root,11.2,2,[834,151,36],glass);
 const density=vessel(dp,L.densityBottle,1.2);
 const markZ=L.densityBottle[2]+E.density.markMM;
 ring(root,4.21,4.5,.45,[834,151,markZ],m.ink,'z');
 box(root,[5,.8,.6],[840,147.3,markZ],m.metal);
 box(root,[42,.8,9],[862,147.3,markZ],cream);
 label('10.000 mL',[38,6],[862,146.8,markZ],'#233c44','y');
 ring(root,1,5,5,[834,151,dp.at(-1)[0]+1.5],m.white,'z');
 display(L.balanceScreen,181,31,(c,r)=>{
  const {w,ht}=lcd(c);c.font=`${ht*.18}px sans-serif`;c.fillText('GROSS',w*.03,ht*.22);c.fillText('g',w*.93,ht*.50);
  c.font=`600 ${ht*.56}px monospace`;c.textAlign='right';c.fillText(r.massG.toFixed(3),w*.85,ht*.48);
  c.textAlign='left';c.font=`${ht*.17}px sans-serif`;c.fillText(r.cellFull?'AT 10.000 mL':r.mode==='empty'?'EMPTY BOTTLE':'FILL / RETURN',w*.03,ht*.84);
 });
 label('20.0 °C',[42,7],[910,175,29.3]);
 const sources={};
 for(const [id,color] of [['reference',refLiquid],['sample',xLiquid]]) {
  const [x,y,z]=L.sources[id];
  box(root,[57,57,8],[x,y,4],teal);cylinder(root,21.2,5,[x,y,z+2.5],glass);
  const p=[[z+5,20],[z+5+E.sourceCapacityML*1000/(Math.PI*400),20]];
  sources[id]=vessel(p,[x,y],1.2,color);
  cylinder(root,23,7,[x,y,p.at(-1)[0]+3.5],m.black);
  cylinder(root,2.8,8,[x+8,y,p.at(-1)[0]+10],m.metal);
  label(id==='reference'?'REF':'X',[29,13],[x,y-21.4,49],'#172e36','y');
  label('20.0 °C',[37,6],[x,y-21.5,32],'#172e36','y');
  for(const v of [40,80,120])label(`${v} —`,[23,5],[x,y-21.4,z+5+v*1000/(Math.PI*400)],'#233b42','y');
  h.cable(root,[[x+8,y,p.at(-1)[0]+14],[x+8,202,165],[300,235,83],[322,214,43]],id==='reference'?blue:orange,1.8);
 }
 // Powered loading/return plumbing is distinct from the atmospheric timed path.
 box(root,[86,54,40],[346,214,20],teal);box(root,[80,48,1.2],[346,214,40.6],cream);
 cylinder(root,12,3,[346,214,42],m.metal);
 const pumpRotor=h.dialKnob(root,[346,214,48],10);
 label('DOSE / RETURN',[75,7],[346,231,41.3]);
 h.cable(root,[[388,216,31],[406,237,72],[598,235,337],[587,117,331],[570,100,314]],m.rubber,2);
 // A separately supported dispenser retracts above the stopper before weighing:
 // no hose load is transmitted to the density bottle in a measurement state.
 const probeTop=dp.at(-1)[0]+30;
 cylinder(root,2.3,probeTop-29,[904,185,(probeTop+29)/2],m.metal);
 box(root,[76,5,4],[869,185,probeTop],m.metal);
 box(root,[5,36,4],[834,168,probeTop],m.metal);
 h.cable(root,[[388,224,28],[733,248,82],[834,202,probeTop+13],[834,151,probeTop]],m.rubber,1.5);
 const densityProbe=cylinder(root,.55,1,[834,151,probeTop],m.steel);
 const densityJet=cylinder(root,.25,1,[834,151,probeTop],liquid);densityJet.castShadow=false;
 // The preparation manifold also has a bottom return connection and a wash
 // branch to each limb. Those valves are isolated throughout A-to-B timing.
 h.cable(root,[[388,206,20],[407,203,40],[454,123,62],[480,100,70]],m.rubber,1.5);
 h.cable(root,[[407,203,40],[581,211,45],[600,130,61],[570,100,70]],m.rubber,1.5);
 const bulb=mesh(root,new THREE.SphereGeometry(1,32,20),m.rubber,[445,102,329]);bulb.scale.set(12,10,17);
 h.cable(root,[[445,102,312],[446,142,303],[480,118,320],[480,100,316]],m.rubber,1.8);
 h.cable(root,[[445,102,346],[422,141,345],[398,149,146],[373,80,107]],m.rubber,1.5);
 cylinder(root,2.5,12,[480,100,308],m.metal);
 box(root,[12,10,9],[480,100,317],m.metal);cylinder(root,7,3,[480,100,323],m.black);
 const vent=h.dialKnob(root,[480,100,331],6);
 // Immersed thermometer and its native linear scale, independently of SET.
 const [tx,ty,tz]=L.thermometer;
 const red=stage.mat('#c51f29',.02,.5),T=E.thermometer;
 // The calibrated scale is unchanged. Ungraduated safety lengths accommodate
 // genuine 16–28 °C excursions without the liquid ever crossing a glass end.
 box(root,[25,2,166],[tx+15,ty+3.2,174],cream);
 box(root,[4,1,T.stemTopMM-T.stemBottomMM],[tx,ty+2.5,(T.stemTopMM+T.stemBottomMM)/2],cream);
 const thermometerScale=texture(260,1660,c=>{
  c.fillStyle='#f2eedf';c.fillRect(0,0,260,1660);c.fillStyle='#273b40';c.strokeStyle='#273b40';
  c.font='48px sans-serif';c.textBaseline='middle';c.textAlign='right';
  for(let i=0;i<=40;i++){
   const t=18+i*.2,z=115+16*(t-18),y=(257-z)*10,major=i%5===0;
   c.lineWidth=major?3:1.5;c.beginPath();c.moveTo(0,y);c.lineTo(major?98:52,y);c.stroke();
   if(major)c.fillText(t.toFixed(0),245,y);
  }
  c.fillText('°C',240,48);
 });
 panel(root,[25,166],[tx+15,ty,174],thermometerScale,'y');
 ring(root,.8,1.5,T.stemTopMM-T.stemBottomMM,[tx,ty,(T.stemTopMM+T.stemBottomMM)/2],glass,'z');
 const thermoBulb=mesh(root,new THREE.SphereGeometry(3,24,16),red,[tx,ty,T.liquidBottomMM-2]);thermoBulb.castShadow=false;
 const bulbGlass=mesh(root,new THREE.SphereGeometry(3.5,24,16),glass,[tx,ty,T.liquidBottomMM-2]);bulbGlass.castShadow=false;
 const thermoColumn=cylinder(root,.65,1,[tx,ty,T.liquidBottomMM+.5],red);thermoColumn.castShadow=false;
 box(root,[59,1.6,32],[tx+59,ty+1.4,263],cream);
 const glassCert=texture(720,380,c=>{
  c.fillStyle='#f2eedf';c.fillRect(0,0,720,380);c.fillStyle='#263b40';c.textAlign='center';c.textBaseline='middle';
  ['G1 / GLASS THERMOMETER','CAL. RANGE 18–26 °C','DIV. 0.2 °C  /  ±0.1 °C'].forEach((s,i)=>{
   c.font=`${i===0?'600 ':''}39px sans-serif`;c.fillText(s,360,68+117*i,696);
  });
 });
 panel(root,[58,31],[tx+59,ty,263],glassCert,'y');
 // Public calibration certificate: reference viscosity, never the unknown's.
 box(root,[266,115,6],[561,-105,3],m.metal);
 const cert=texture(1320,550,c=>{
  c.fillStyle='#eee9d9';c.fillRect(0,0,1320,550);c.fillStyle='#263c43';c.textAlign='left';c.textBaseline='middle';
  const lines=[['REF / MEASURED AT 20.0 °C',44],
   [`μ₀ = ${(E.referenceViscosityPaS*1000).toFixed(3)} ± 0.003 mPa·s`,55],
   ['DENSITY BOTTLE: 10.000 mL / 20.0 °C',40],
   [`EMPTY BOTTLE: ${E.density.glassMassG.toFixed(3)} g`,41],
   [`SAME MARKS A → B: ${MARKED_ML.toFixed(3)} mL`,42],
   ['1 mPa·s = 0.001 Pa·s   |   CHARGE 40.00 mL',34]];
  lines.forEach(([text,size],i)=>{c.font=`${i<2?'600 ':''}${size}px sans-serif`;c.fillText(text,30,48+90*i,1260);});
 });
 panel(root,[260,109],[561,-105,6.1],cert);
 let maxPenetration=0;
 function sync() {
  liquid.color.set(state.fluid==='sample'?'#be7b2c':'#248ab0');
  upper.update(state.upperML);receiver.update(state.receiverML);density.update(state.densityCellML);
  // The guided return dip-tube fits inside the stopper's 1 mm radius opening.
  // During delivery it is parked above the bottle; the jet ceases before weighing.
  const probeBottom=state.mode==='purging'?dp[0][0]+2:dp.at(-1)[0]+8;
  densityProbe.scale.z=probeTop-probeBottom;densityProbe.position.z=(probeTop+probeBottom)/2;
  densityJet.visible=state.mode==='filling'&&state.densityCellML<E.density.volumeML-1e-8;
  densityJet.scale.z=Math.max(1e-6,probeBottom-density.level);densityJet.position.z=(probeBottom+density.level)/2;
  for(const id of ['reference','sample'])sources[id].update(state.sourceML[id]);
  bendFluid.visible=state.baseML>1e-9;
  if(state.baseML>1e-9&&Math.abs(lastBase-state.baseML)>1e-8) {
   const fraction=Math.min(1,state.baseML/BASE_ML);
   class PartialBend extends THREE.Curve {getPoint(t,target=new THREE.Vector3()){return bendCurve.getPoint(.5*(1-fraction)+t*fraction,target);}}
   bendFluid.geometry.dispose();bendFluid.geometry=new THREE.TubeGeometry(new PartialBend(),96,E.uBend.radiusMM,24,false);lastBase=state.baseML;
  }
  for(const id of ['bath','vacuum'])h.spin(knobs[id],-TAU*state.winding[id]+Math.PI/2);
  h.spin(pumpRotor,-TAU*(state.chargeML+state.densityCellML)/10);
  h.spin(vent,state.mode==='ready'?0:state.mode==='drawing'?-Math.PI/2:Math.PI/2);
  const thermoTop=T.mark18MM+T.mmPerC*(state.bathC-T.minC),thermoBottom=T.liquidBottomMM;
  thermoColumn.scale.z=thermoTop-thermoBottom;thermoColumn.position.z=(thermoTop+thermoBottom)/2;
  maxPenetration=Math.max(maxPenetration,T.stemBottomMM-thermoBottom,thermoTop-T.stemTopMM,0);
  const r=read(),key=JSON.stringify(r);
  for(const d of displays)if(d.last!==key){d.draw(d.tex.canvas.getContext('2d'),r);d.tex.texture.needsUpdate=true;d.last=key;}
  for(const [moving,statorTop] of [[knobs.bath,114],[knobs.vacuum,114],[pumpRotor,43.5],[vent,324.5]]) {
   const bounds=new THREE.Box3().setFromObject(moving);
   maxPenetration=Math.max(maxPenetration,statorTop-bounds.min.z,0);
  }
  for(const v of vessels)maxPenetration=Math.max(maxPenetration,v.profile[0][0]-v.level,v.level-v.profile.at(-1)[0],0);
 }
 const baseRender=stage.render;sync();
 return {...stage,render(view){sync();baseRender(view);},audit(){return {
  max_recorded_penetration:maxPenetration,
  bath_travel_turns:state.winding.bath,vacuum_travel_turns:state.winding.vacuum,
  control_stop_violation_turns:Math.max(0,-state.winding.bath,state.winding.bath-8,-state.winding.vacuum,state.winding.vacuum-6),
  capillary_length_mm:E.upperProfile[1][0]-E.upperProfile[0][0],
  capillary_bore_radius_mm:E.upperProfile[0][1],
  marked_volume_ml:profileVolumeML(upper.profile,E.marks.upperMM)-profileVolumeML(upper.profile,E.marks.lowerMM),
  upper_meniscus_mm:upper.level,receiver_meniscus_mm:receiver.level,gravity_head_mm:upper.level-receiver.level,
  charge_conservation_error_ml:Math.abs(state.chargeML-state.baseML-state.upperML-state.receiverML),
  inventory_conservation_error_ml:Math.abs(state.sourceML.reference+state.sourceML.sample+state.chargeML+state.densityCellML-2*E.sourceInitialML),
  density_calibration_error_ml:Math.abs(profileVolumeML(dp,markZ)-E.density.volumeML),
  thermometer_geometry_error_mm:Math.abs(thermoColumn.position.z+thermoColumn.scale.z/2-(T.mark18MM+T.mmPerC*(state.bathC-T.minC))),
  thermometer_off_scale:state.bathC<T.minC?'below':state.bathC>T.maxC?'above':null,
  thermometer_end_clearance_mm:Math.min(thermoColumn.position.z-thermoColumn.scale.z/2-T.stemBottomMM,T.stemTopMM-(thermoColumn.position.z+thermoColumn.scale.z/2)),
  density_probe_bottom_mm:densityProbe.position.z-densityProbe.scale.z/2,
  density_probe_stop_violation_mm:Math.max(0,dp[0][0]+2-(densityProbe.position.z-densityProbe.scale.z/2)),
  density_weighing_clearance_mm:state.mode==='loaded'?(densityProbe.position.z-densityProbe.scale.z/2)-(dp.at(-1)[0]+4):null,
  liquid_mesh_volume_error_ml:Math.max(...vessels.map(v=>Math.abs(profileVolumeML(v.profile,v.level)-v.volume))),
  scope:'Native mm: complete rotor sweeps versus stators; constrained liquid boundaries, calibrated profiles and conserved stocks. Static glass clamps/plumbing contacts are intentional. No flexible-hose or refraction solver.'
 };}};
}

