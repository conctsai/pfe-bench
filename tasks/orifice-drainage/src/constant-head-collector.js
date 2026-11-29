import {THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {CH,chReceiverSolids} from './constant-head-geometry.js';

export function buildConstantHeadCollector(stage,mat,state) {
 const {root,box,cylinder,ring,mesh,materials:m}=stage,h=hardware(stage),C=CH.capture,R=CH.receiver,S=CH.splitter;
 const label=(text,size,p)=>h.print(root,text,size,p,'#253e47','y');
 // A hollow capture funnel: the jet passes through its actual rectangular rim.
 const [x,y]=C.center,upper=[[-105,-72.5],[105,-72.5],[105,72.5],[-105,72.5]],lower=[[-10,-10],[10,-10],[10,10],[-10,10]];
 const shell=mat.teal.clone();shell.side=THREE.DoubleSide;
 for(let i=0;i<4;i++) {
  const j=(i+1)%4,points=[...upper[i],C.rimZ,...upper[j],C.rimZ,...lower[j],C.throatZ,...lower[i],C.throatZ];
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();mesh(root,g,shell,[x,y,0]);
 }
 for(const side of [-1,1]) {
  box(root,[220,4,4],[x,y+side*74.5,C.rimZ],m.metal);
  box(root,[4,153,4],[x+side*107,y,C.rimZ],m.metal);
 }
 for(const dx of [-104,110])box(root,[8,8,204],[x+dx,158,102],mat.teal);
 box(root,[228,8,8],[x+3,158,200],mat.teal);
 ring(root,8,11,8,[x,y,169],m.metal,'z');
 // Hollow two-port chamber with a genuinely constrained pivoting vane.
 for(const dy of [-31,31])box(root,[66,2,48],[x,y+dy,148],mat.glass).castShadow=false;
 for(const dx of [-32,32])box(root,[2,60,48],[x+dx,y,148],m.metal);
 const plate=(z,holes)=>{
  const s=new THREE.Shape();s.moveTo(-33,-32);s.lineTo(33,-32);s.lineTo(33,32);s.lineTo(-33,32);s.closePath();
  for(const [cx,r] of holes){const p=new THREE.Path();p.absarc(cx,0,r,0,2*Math.PI,true);s.holes.push(p);}
  mesh(root,new THREE.ExtrudeGeometry(s,{depth:2,bevelEnabled:false,curveSegments:24}),m.metal,[x,y,z]);
 };
 plate(170,[[0,8]]);plate(124,[[-23,7],[23,7]]);
 box(root,[2,56,5],[x,y,128.5],m.metal);
 const vane=box(root,S.vaneSize,S.center,mat.brass);
 cylinder(root,2.5,60,[x,40,148],m.metal,'y');
 const lever=stage.knob(root,CH.diverter,16,'y');stage.register('timer',lever,['press']);
 label('COLLECT / BYPASS',[139,11],[624,16,121]);
 for(const xx of [601,647])ring(root,5,7,8,[xx,y,124],m.metal,'z');
 h.cable(root,[[647,y,120],[647,y,116],[721,y,116],[748,192,94],[778,312,25]],m.metal,5);
 label('TO DRAIN',[82,10],[754,176,81]);
 // A low, missed jet cannot pass through the weighed receiver. This apron is
 // fixed to the bench, slopes to a separate drain, and ends before the spout.
 const W=CH.waste,wz=x=>W.rightZ+W.slope*(x-W.rightX),vertices=[];
 for(const dz of [-W.thickness,0])for(const [xx,yy] of [[W.leftX,W.frontY],[W.rightX,W.frontY],[W.rightX,W.backY],[W.leftX,W.backY]])vertices.push(xx,yy,wz(xx)+dz);
 const apron=new THREE.BufferGeometry();apron.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
 apron.setIndex([0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7]);apron.computeVertexNormals();mesh(root,apron,m.metal);
 for(const xx of [461,588]) {
  const top=wz(xx)-W.thickness;
  box(root,[4,4,top],[xx,152,top/2],mat.teal);
  box(root,[4,21,2],[xx,143.5,top-1],mat.teal);
 }
 h.cable(root,[[455,85,114],[450,85,105],[450,185,40],[450,310,25]],m.metal,5);
 for(const [id,p] of Object.entries(chReceiverSolids())) {
  const material=id==='platform'?mat.teal:id==='floor'||id.startsWith('rim')?m.metal:mat.glass;
  box(root,p.size,p.center,material).castShadow=material!==mat.glass;
 }
 for(const xx of [-80,80])for(const yy of [-54,54])cylinder(root,7,22,[R.center[0]+xx,y+yy,11],m.metal);
 for(const xx of [-65,65])cylinder(root,CH.loadCell.radius,CH.loadCell.height,[R.center[0]+xx,y,CH.loadCell.z],m.metal);
 label('RECEIVER / g',[150,13],[R.center[0],-6.2,69]);
 const water=box(root,[R.width,R.depth,1],[R.center[0],y,R.floorZ],mat.water);water.castShadow=false;
 const surface=mesh(root,new THREE.PlaneGeometry(R.width,R.depth),mat.surface,[R.center[0],y,R.floorZ]);surface.castShadow=false;
 // Graduations are geometrical volume, independently of the load cell.
 const tex=stage.texture(160,800,c=>{
  c.fillStyle='#f8f4e7';c.fillRect(0,0,160,800);c.fillStyle=c.strokeStyle='#263f47';c.font='28px sans-serif';c.textBaseline='middle';
  for(let ml=0;ml<=2400;ml+=100){const yy=800-ml/2436*800;c.beginPath();c.moveTo(ml%500?110:65,yy);c.lineTo(160,yy);c.stroke();if(ml%500===0&&ml>0)c.fillText(String(ml),3,yy);}
 });
 stage.panel(root,[22,80],[R.center[0]-82,-6.3,70],tex,'y');label('mL',[22,8],[R.center[0]-82,-6.3,117]);
 const stream=mesh(root,new THREE.BufferGeometry(),mat.surface);stream.castShadow=false;
 function updateDrops() {
  const positions=[],indices=[],K=10,N=3;
  for(const p of state.collectionFlight) {
   const lo=Math.max(0,state.t-(p.endS-p.flightS)),hi=Math.min(p.flightS,state.t-(p.startS-p.flightS));
   if(hi<=lo)continue;
   const offset=positions.length/3;
   for(let i=0;i<=N;i++) {
    const t=lo+(hi-lo)*i/N,v=p.exitMS+CH.g*t,r=Math.sqrt(p.flowM3s/(Math.PI*v))*1000;
    for(let k=0;k<K;k++){const a=2*Math.PI*k/K;positions.push(R.center[0]+r*Math.cos(a),R.center[1]+r*Math.sin(a),R.spoutZ-(p.exitMS*t+.5*CH.g*t*t)*1000);}
   }
   for(let i=0;i<N;i++)for(let k=0;k<K;k++){const a=offset+i*K+k,b=offset+i*K+(k+1)%K;indices.push(a,b,a+K,b,b+K,a+K);}
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();stream.geometry.dispose();stream.geometry=g;stream.visible=positions.length>0;
 }
 return {update(){
  const depth=state.catchM3/(R.width*R.depth*1e-9),level=R.floorZ+depth;
  water.visible=surface.visible=depth>.001;water.scale.z=Math.max(.001,depth);water.position.z=R.floorZ+depth/2;surface.position.z=level;
  vane.rotation.y=state.diverterAngleDeg*Math.PI/180;h.spin(lever,state.diverterAngleDeg*Math.PI/180);
  updateDrops();
 }};
}
