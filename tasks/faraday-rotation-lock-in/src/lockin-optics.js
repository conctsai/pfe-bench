import {THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {AC} from './lockin-geometry.js';

export function buildACOptics(stage){
 const {root,materials:m,box,cylinder,ring}=stage,h=hardware(stage),L=AC.layout,C=AC.coil;
 const navy=stage.mat('#244e67',.45,.35),copper=stage.mat('#b77743',.72,.3),red=stage.mat('#ab4135',.3,.4);
 const lens=stage.mat('#3c8a79',.12,.18);lens.transparent=true;lens.opacity=.38;lens.depthWrite=false;
 const [cx,cy,cz]=L.axis,railTop=L.rail.center[2]+L.rail.size[2]/2,checks=[];
 const label=(text,size,pos,color='#243e49')=>h.print(root,text,size,pos,color);
 const rail=box(root,L.rail.size,L.rail.center,m.black);rail.name='optical-rail';checks.push({object:rail,box:L.rail});
 for(const x of [175,1010])box(root,[56,68,14],[x,cy,7],m.black);
 for(const y of [-20,20])box(root,[L.rail.size[0]-12,5,3],[600,cy+y,railTop+1.5],m.metal);
 function mount(x,r,title){
  box(root,[46,55,8],[x,cy,railTop+7],m.black);
  const bottom=railTop+11,top=cz-r;
  cylinder(root,7,top-bottom,[x,cy,(top+bottom)/2],m.steel);
  for(const dx of [-16,16])stage.bolt(root,[x+dx,cy-18,railTop+11.5],2.3);
  label(title,[44,8],[x,cy-25,railTop+11.7]);
 }
 mount(L.sourceX,22,'532 nm');mount(L.polarizerX,38,'P');mount(L.splitterX,17,'95 : 5');
 mount(L.analyzerX,47,'A');mount(L.detectorX,24,'PD');
 for(const dx of [-75,75])mount(cx+dx,C.outerRadius,'');
 cylinder(root,22,62,[L.sourceX,cy,cz],navy,'x');
 cylinder(root,11,21,[L.sourceX+41.5,cy,cz],m.black,'x');
 cylinder(root,9,2,[L.sourceX+53,cy,cz],lens,'x');
 box(root,[49,19,2],[L.sourceX,cy,cz+22],m.black);
 label('532 nm CW',[46,8],[L.sourceX,cy,cz+23.1],'#e7f0e3');
 ring(root,22,38,12,[L.polarizerX,cy,cz],m.black);
 ring(root,22,26,14,[L.polarizerX,cy,cz],m.metal);
 cylinder(root,21.8,1.4,[L.polarizerX,cy,cz],lens,'x');
 box(root,[.5,39,.65],[L.polarizerX-7.2,cy,cz],m.metal);
 // A real tap monitor observes source stability, not the unknown rotation.
 box(root,[28,28,5],[L.splitterX,cy,cz-14.5],m.black);
 box(root,[24,24,24],[L.splitterX,cy,cz],lens);
 const divider=box(root,[.7,30,24],[L.splitterX,cy,cz],lens);divider.rotation.z=Math.PI/4;
 cylinder(root,18,30,[L.splitterX,277,cz],m.black,'y');
 ring(root,9,18,4,[L.splitterX,260,cz],m.metal,'z').rotation.x=Math.PI/2;
 cylinder(root,8.8,1,[L.splitterX,257.5,cz],lens,'y');
 box(root,[52,45,8],[L.splitterX,277,4],m.black);
 cylinder(root,6,cz-26,[L.splitterX,277,(cz-26)/2+8],m.steel);
 label('REF PD · 5%',[84,10],[L.splitterX,277,cz+19],'#183b42');

 ring(root,14,C.radius-5,C.length+10,[cx,cy,cz],m.black);
 ring(root,C.radius-5,C.radius+4.2,C.length,[cx,cy,cz],copper);
 const helix=[],turns=C.turns/10;
 for(let i=0;i<=turns*12;i++){
  const f=i/(turns*12),a=2*Math.PI*turns*f;
  helix.push(new THREE.Vector3(cx-C.length/2+.5+f*(C.length-1),cy+(C.radius+4.5)*Math.cos(a),cz+(C.radius+4.5)*Math.sin(a)));
 }
 stage.mesh(root,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helix),turns*12,.42,6,false),copper);
 for(const sign of [-1,1]){
  ring(root,14,C.outerRadius,6,[cx+sign*(C.length/2+3),cy,cz],m.black);
  ring(root,14,17,7,[cx+sign*(C.length/2+4),cy,cz],m.metal);
 }
 const glass=cylinder(root,6,C.sampleLength,[cx,cy,cz],lens,'x');glass.name='glass-rod';
 checks.push({object:glass,origin:[cx,cy,cz],axis:0,radius:6,lo:-C.sampleLength/2,hi:C.sampleLength/2});
 for(const sign of [-1,1])ring(root,6.2,9,3,[cx+sign*(C.sampleLength/2+2),cy,cz],m.metal);
 const bearing=ring(root,38.5,47,12,[L.analyzerX,cy,cz],navy);bearing.name='analyzer-bearing';
 checks.push({object:bearing,origin:[L.analyzerX,cy,cz],axis:0,radius:47,inner:38.5,lo:-6,hi:6});
 const rotor=new THREE.Group();rotor.name='analyzer-rotor';rotor.position.set(L.analyzerX,cy,cz);root.add(rotor);
 ring(rotor,22,37,8,[0,0,0],m.metal);cylinder(rotor,21.8,1.5,[0,0,0],lens,'x');
 box(rotor,[.6,40,.65],[-4.8,0,0],m.black);box(rotor,[1,12,1.6],[-4.8,30,0],red);
 for(let i=0;i<36;i++){
  const a=i*Math.PI/18,tick=box(root,[.5,i%3?3:6,.8],[L.analyzerX-6.3,cy+43*Math.cos(a),cz+43*Math.sin(a)],m.white);
  tick.rotation.x=a;
 }
 const driveCenter=[L.analyzerX+12,cy-24,cz-38],driveSize=[16,14,16];
 const drive=box(root,driveSize,driveCenter,m.black);drive.name='analyzer-drive-case';checks.push({object:drive,box:{center:driveCenter,size:driveSize}});
 h.cable(root,[[600,-175,100],[665,-164,99],[687,-145,99],[687,-60,99],[687,4,99],[790,99,94],driveCenter],m.rubber,2.3);
 cylinder(root,24,38,[L.detectorX,cy,cz],m.black,'x');
 ring(root,11,24,7,[L.detectorX-20,cy,cz],m.metal);
 const glow=stage.mat('#153f29',.1,.2);cylinder(root,10.8,1,[L.detectorX-24,cy,cz],glow,'x');
 const guide=stage.mat('#49c975',0,.6);guide.transparent=true;guide.opacity=.25;guide.emissive.set('#104323');
 const ray=(a,b,axis='x')=>{const n=cylinder(root,.55,b[0]-a[0],[(a[0]+b[0])/2,a[1],a[2]],guide,axis);n.userData.opticalGuide=true;return n;};
 ray([L.sourceX+54,cy,cz],[L.analyzerX-7,cy,cz]);
 ray([L.analyzerX+7,cy,cz],[L.detectorX-24,cy,cz]);
 const tap=cylinder(root,.45,77,[L.splitterX,218.5,cz],guide,'y');tap.userData.opticalGuide=true;
 // Coaxial detector inputs to the lock-in's signal/DC and reference monitor.
 const sig=h.terminal(root,[1100,-27,95],m.black),ref=h.terminal(root,[483,-27,95],m.black);
 label('SIG',[25,7],[1100,-46,94.3]);label('MON',[25,7],[483,-47,94.3]);
 const signalCable=h.cable(root,[[L.detectorX+15,cy,cz-22],[1119,173,80],[1138,58,28],
  [1138,-28,43],[1136,-27,118],[1118,-27,117],sig],m.rubber,1.9);
 signalCable.name='detector-signal-cable';
 const monitorCable=h.cable(root,[[L.splitterX,291,cz-13],[419,282,49],[444,188,24],[446,51,26],
  [464,18,114],[479,1,117],ref],m.rubber,1.8);
 monitorCable.name='optical-monitor-cable';
 for(let i=0;i<2;i++){
  const color=i?m.rubber:red;
  const from=h.terminal(root,[85,-168-i*79,95],color);
  const tx=cx+(i?1:-1)*85,to=h.terminal(root,[tx,cy-34,cz+25],color);
  box(root,[21,18,8],[tx,cy-34,cz+21],m.black);
  const riser=i?737:442;
  h.cable(root,[from,[40-i*10,-164-i*73,79],[38-i*10,50,23],[riser,111,23],
   [riser,124,92],[riser,151,cz+32],to],color,1.8);
 }
 return {rotor,checks,update(r){const f=Math.max(0,Math.min(1,r.dcUW/1100));glow.emissive.setRGB(0,.35*f,.06*f);}};
}
