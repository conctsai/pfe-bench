import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {TDR,wetLengthMm} from './tdr-geometry.js';
import {drawReflectionScreen} from './tdr-display.js';
import {STANDARD_PF} from './tdr-instrument.js';

export function makeTdrRenderer(canvas,state,renderSize,read) {
 const stage=createStage(canvas,{renderSize});
 const {root,materials:m,box,cylinder,ring,panel,texture}=stage,h=hardware(stage),M=TDR.mechanics;
 const cream=stage.mat('#e9e2d1',.08,.65),orange=stage.mat('#b96d36',.3,.48);
 const slate=stage.mat('#364a58',.5,.38),gold=stage.mat('#b69652',.65,.32);
 const green=stage.mat('#368268',.1,.48);
 const glass=stage.mat('#c5e0e5',0,.14);glass.transparent=true;glass.opacity=.20;glass.depthWrite=false;
 const oil=stage.mat('#d4b369',0,.35);oil.transparent=true;oil.opacity=.23;oil.depthWrite=false;
 const sample=stage.mat('#559c92',0,.34);sample.transparent=true;sample.opacity=.29;sample.depthWrite=false;
 const print=(text,size,pos,color)=>h.print(root,text,size,pos,color??'#243d45');
 box(root,TDR.bench.size,TDR.bench.center,m.bench);
 box(root,[1080,9,20],[600,295,-5],m.black);
 h.housing(root,TDR.console.size,TDR.console.center,slate,10);
 box(root,[446,326,2],[360,40,135],cream);
 box(root,[448,6,40],[360,-124,82],orange);
 print('TDR–5',[74,10],[360,195,136.2]);
 const [sx,sy,sz]=TDR.screen.center,[sw,sh]=TDR.screen.size;
 box(root,[sw+9,sh+9,2.5],[sx,sy,sz-1.85],m.black);
 const screen=texture(1980,860,()=>{}),screenFace=panel(root,[sw,sh],[sx,sy,sz],screen);
 if(screenFace) screenFace.castShadow=false;
 const knobs={};
 for(const id of ['width','depth',...(state.minimal?['cursor','input']:[])]) {
  const [x,y,z]=TDR.controls[id];
  const small=id==='cursor'||id==='input';
  ring(root,small?13:23,small?17:31,.6,[x,y,136.4],m.metal,'z');
  for(let i=0;i<(small?0:20);i++) {
   const a=i*Math.PI/10,tick=box(root,[.7,i%5?3:5,.15],[x+27*Math.sin(a),y+27*Math.cos(a),136.8],m.ink);
   tick.rotation.z=-a;
  }
  knobs[id]=h.dialKnob(root,[x,y,z],small?12:M.knobRadius);stage.register(id,knobs[id],['turn']);
 }
 print('T',[110,9],[285,-104,136.2]);
 print('µs',[23,7],[285,-24,136.2]);
 print('z',[95,9],[424,-104,136.2]);
 print('mm',[23,7],[424,-24,136.2]);
 const buttons={};
 for(const [id,title,color] of [['power','POWER',green],['bath','↔',orange],...(state.minimal?[['trigger','TRIGGER',green]]:[])]) {
  buttons[id]=cylinder(root,10,5,TDR.controls[id],color);
  stage.register(id,buttons[id],['press']);
  ring(root,10.6,12,1,[TDR.controls[id][0],TDR.controls[id][1],137],m.metal,'z');
  print(title,[id==='power'?62:93,8],[TDR.controls[id][0],id==='trigger'?-42:-90,136.2]);
 }
 print('0',[12,7],[424,-115,136.2]);
 if(state.minimal){print('CURSOR',[48,6],[360,-93,136.2]);print('INPUT',[46,6],[491,-80,136.2]);
  print('1  2  3',[83,6],[491,-124,136.2]);}
 const port=h.terminal(root,[563,-109,138],m.black);
 print('50 Ω',[34,6],[562,-92,136.2]);

 // Two open, bulk-liquid wells on a motorized keyed linear tray.
 box(root,[450,238,17],[825,28,8.5],slate);
 box(root,[446,234,1],[825,28,17.5],m.metal);
 for(const y of [-47,83]) box(root,[440,5,1],[810,y,18.5],m.black);
 for(const x of [591,1029]) box(root,[8,8,5],[x,81,21.5],orange);
 const tray=new THREE.Group();root.add(tray);
 box(tray,[280,128,1.5],[885,18,19.75],slate);
 const fluids=[];
 for(let i=0;i<2;i++) {
  const [x,y]=TDR.cupCenters[i];
  cylinder(tray,M.cupOuterRadius,1.5,[x,y,21.25],m.white);
  const wall=ring(tray,M.cupInnerRadius,M.cupOuterRadius,M.cupRim-M.cupFloor,
   [x,y,(M.cupRim+M.cupFloor)/2],glass,'z');wall.castShadow=false;
  ring(tray,M.cupInnerRadius,M.cupOuterRadius,1.2,[x,y,M.cupRim-.6],m.metal,'z');
  const fluid=cylinder(tray,M.cupInnerRadius-.15,M.fluidTop-M.cupFloor,[x,y,(M.fluidTop+M.cupFloor)/2],i?sample:oil);
  fluid.castShadow=false;
  const surface=ring(tray,M.cupInnerRadius-.7,M.cupInnerRadius,.5,[x,y,M.fluidTop],i?sample:oil,'z');surface.castShadow=false;
  fluids.push({fluid,surface});
  h.print(tray,i?'SAMPLE':'εr 2.50',[94,9],[x,-39,20.6],i?'#d3f1e4':'#f7e5b5');
 }
 // Stand, two real collars and a sliding bored carriage.
 cylinder(root,M.postRadius,280,[810,M.postY,158],m.steel);
 cylinder(root,16,5,[810,M.postY,20.5],slate);
 ring(root,9.2,13,6,[810,M.postY,126],gold,'z');
 ring(root,9.2,13,6,[810,M.postY,232],gold,'z');
 cylinder(root,13,5,[810,M.postY,300.5],m.black);
 // The slack loop is anchored, not suspended from an invisible point.
 ring(root,9.2,13,5,[810,M.postY,268],gold,'z');
 box(root,[41,7,5],[839.5,145,268],slate);
 box(root,[7,19,5],[860,154.5,268],slate);
 cylinder(root,5,10,[860,164,268],m.metal,'y');
 const head=new THREE.Group();root.add(head);
 cylinder(head,M.headRadius,M.headHeight,[0,0,188],cream);
 ring(head,3,17,1,[0,0,194.5],orange,'z');
 for(let i=0;i<TDR.rodXY.length;i++) {
  const [x,y]=TDR.rodXY[i];
  cylinder(head,TDR.rodRadiusMm,TDR.rodLengthMm,[x,y,152],i===0?gold:m.steel);
  ring(head,1.3,2.1,1,[x,y,182.5],m.ink,'z');
 }
 cylinder(head,M.neckRadius,17,[0,0,202.5],m.steel);
 box(head,[16,115,8],[0,57.5,215],slate);
 ring(head,M.guideBore,15,18,[0,127,220],slate,'z');
 box(head,[25,2,1],[27.5,125,220],orange);
 // Native descent marks: 1 mm divisions, 10 mm numbered. No scale dilation.
 box(root,[22,1,110],[863,141,183],cream);
 const scale=texture(220,1100,c=>{
  c.fillStyle='#e9e2d1';c.fillRect(0,0,220,1100);
  c.fillStyle='#263e47';c.font='40px sans-serif';c.textBaseline='middle';
  for(let d=0;d<=82;d++) {
   const y=(238-(220-d))*10;
   c.fillRect(0,y-1,d%10===0?82:40,2);
   if(d%10===0)c.fillText(String(d),106,y);
  }
  c.font='36px sans-serif';c.fillText('mm',98,55);
 });
 panel(root,[22,110],[863,140.4,183],scale,'y');

 // Route the fixed coax OUTSIDE the entire moving-cup envelope. The slack
 // pigtail above the rim follows the head; the tray never drags a cable.
 h.cable(root,[port,[616,-152,103],[976,-151,43],[1090,-83,83],[1095,144,195],[993,199,267],[860,164,268]],m.rubber,2.1);
 const flex=h.cable(root,[[860,164,268],[905,123,279],[903,0,260],[850,-18,220],[810,18,201]],m.rubber,1.8);
 let oldDepth=null;
 function syncMotion() {
  h.spin(knobs.width,-2*Math.PI*state.winding.width);
  h.spin(knobs.depth,-2*Math.PI*state.winding.depth);
  if(state.minimal){h.spin(knobs.cursor,-2*Math.PI*state.cursorRatio/.5);h.spin(knobs.input,-Math.PI*state.inputIndex);}
  head.position.set(810,18,-state.depthMm);tray.position.x=state.trayMm;
  if(state.minimal)for(let i=0;i<fluids.length;i++){
   const aligned=Math.abs(TDR.cupCenters[i][0]+state.trayMm-810)<1e-8;
   const rise=aligned?TDR.rodXY.length*TDR.rodRadiusMm**2/M.cupInnerRadius**2*wetLengthMm(state.depthMm):0;
   fluids[i].fluid.scale.z=1+rise/(M.fluidTop-M.cupFloor);
   fluids[i].fluid.position.z=(M.fluidTop+M.cupFloor+rise)/2;
   fluids[i].surface.position.z=M.fluidTop+rise;
  }
  buttons.power.material=state.power?green:m.black;
  if(oldDepth!==state.depthMm) {
   const d=state.depthMm,points=[[860,164,268],[905,123,279],[903,0,260-d*.3],[850,-18,220-d*.8],[810,18,201-d]];
   flex.geometry.dispose();flex.geometry=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),64,1.8,12,false);
   oldDepth=d;
  }
 }
 // A switched physical capacitor, not a certificate or coefficient board.
 const [cx,cy,cz]=TDR.standard.center;
 cylinder(root,TDR.standard.radius,4,[cx,cy,2],m.black);
 cylinder(root,TDR.standard.radius,TDR.standard.height,[cx,cy,cz],m.metal);
 ring(root,17,19,1,[cx,cy,cz+11.5],m.black,'z');
 print(STANDARD_PF.toFixed(3)+' pF',[31,5],[cx,cy,cz+11.6]);
 const standardPort=h.terminal(root,[cx,cy+21,cz],m.black);
 const referencePort=h.terminal(root,[567,-35,138],m.black);
 h.cable(root,[standardPort,[cx,cy+38,cz+4],[605,-168,58],referencePort],m.rubber,1.4);
 let last='';
 function render(view) {
  syncMotion();const r=read(),key=JSON.stringify(r);
  if(screen&&last!==key) {drawReflectionScreen(screen.canvas.getContext('2d'),r);screen.texture.needsUpdate=true;last=key;}
  stage.render(view);
 }
 return {render,hit:stage.hit,focus:stage.focus,controlPoint:stage.controlPoint,
  audit:()=>read.physicsReport(),destroy:stage.destroy};
}
