import {THREE,project} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {BALANCE as B,balanceFixtures,balanceBearings,movingBalanceFixtures,panPosition,residualAngle,beamPoint} from './mass-balance.js';

export function installMassBalance(stage,s){
 if(!s.balance)return {update(){}};
 const {root,materials:m,box,cylinder,texture,panel,mesh,register}=stage,h=hardware(stage);
 function identify(object,role,f){object.traverse(o=>{if(o.isMesh){o.userData.balanceRole=role;o.userData.balanceTag=f.tag;o.userData.balanceAssembly=f.assembly??null;}});return object;}
 function solid(f,role){
  const material=m[f.material]??m.metal;
  const o=f.type==='box'?box(root,f.size,f.pos,material):cylinder(root,f.r,f.length,f.pos,material,f.axis??'z');
  if(f.rotationY!==undefined)o.rotation.y=f.rotationY;
  return identify(o,role,f);
 }
 for(const f of balanceFixtures())if(f.type!=='hull'&&!f.tag.startsWith('balance:knob'))solid(f,'fixed');
 // The exact same 64-sided annular passage as the contact geometry. Do not
 // render a solid bearing housing and merely exempt a shaft penetration.
 for(const b of balanceBearings()){
  const vertices=[],indices=[];
  for(let i=0;i<b.segments;i++){
   const a=2*Math.PI*i/b.segments,d=2*Math.PI*(i+1)/b.segments,base=vertices.length/3;
   for(const y of [-b.width/2,b.width/2])for(const [r,t]of [[b.inner,a],[b.outer,a],[b.outer,d],[b.inner,d]])vertices.push(r*Math.cos(t),y,r*Math.sin(t));
   for(const tri of [[0,1,2],[0,2,3],[4,6,5],[4,7,6],[1,5,6],[1,6,2],[0,7,4],[0,3,7]])indices.push(...tri.map(k=>k+base));
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setIndex(indices);g.computeVertexNormals();
  identify(mesh(root,g,m.steel,b.pos),'fixed-ring',{tag:b.tag});
 }
 const moving=movingBalanceFixtures(s.balance).map(f=>solid(f,'moving'));
 const upper=new THREE.Group(),panMarks=new THREE.Group();root.add(upper,panMarks);upper.position.set(...B.pivot);
 h.print(panMarks,'RP',[9,5],[0,-12,.04],'#3c4b50','z');
 function rule(y,coarse){
  const tex=texture(1584,120,c=>{
   c.fillStyle='#efe9d5';c.fillRect(0,0,1584,120);c.fillStyle=c.strokeStyle='#172a33';c.lineWidth=2;
   c.font='37px sans-serif';c.textAlign='center';c.textBaseline='middle';const N=coarse?20:100;
   for(let i=0;i<=N;i++){
    const x=36+1440*i/N,major=i%(coarse?5:10)===0;
    c.beginPath();c.moveTo(x,coarse?6:114);c.lineTo(x,coarse?(major?52:32):(major?68:87));c.stroke();
    if(major)c.fillText(coarse?i*10:i/10,x,coarse?87:31);
   }
   c.fillText('g',1548,coarse?87:31);
  });
  panel(upper,[132,10],[B.zeroOffset+63,y,.52],tex,'z');
 }
 rule(39,true);rule(-22,false);
 const indices=[];
 for(const [coarse,y,to]of [[true,13,30],[false,-9,-13]]){
  const group=new THREE.Group();upper.add(group);group.position.y=y;
  const sign=Math.sign(to),shape=new THREE.Shape();shape.moveTo(-1.2,to-2*sign);shape.lineTo(1.2,to-2*sign);shape.lineTo(0,to);shape.closePath();
  mesh(group,new THREE.ShapeGeometry(shape),m.ink,[0,0,.85]);indices.push(group);
 }
 const arrow=new THREE.Shape();arrow.moveTo(B.pointerArm-4,-1.1);arrow.lineTo(B.pointerArm,0);arrow.lineTo(B.pointerArm-4,1.1);arrow.closePath();
 const pointer=mesh(upper,new THREE.ShapeGeometry(arrow),m.ink,[0,-35.06,0]);pointer.rotation.x=Math.PI/2;
 const scale=texture(560,480,c=>{
  c.fillStyle='#f2eddd';c.fillRect(0,0,560,480);c.fillStyle=c.strokeStyle='#21333b';c.textAlign='left';c.textBaseline='middle';c.font='40px sans-serif';
  for(let i=-30;i<=30;i++){
   const z=-B.pointerArm*Math.sin(residualAngle(i/10)),yy=240-z*20;
   c.lineWidth=i===0?3:1.4;c.beginPath();c.moveTo(64,yy);c.lineTo(i%10===0?180:i%5===0?146:109,yy);c.stroke();
   if(i%10===0)c.fillText(i>0?'+'+(i/10):String(i/10),202,yy);
  }
  c.font='38px sans-serif';c.fillText('g',423,53);
 });panel(root,[28,24],B.scaleFace,scale,'y');
 const cert=texture(480,510,c=>{
  c.fillStyle='#e8e1cc';c.fillRect(0,0,480,510);c.fillStyle='#203846';c.textAlign='center';c.font='63px sans-serif';c.fillText('RP-210',240,91);c.font='48px sans-serif';
  c.fillText('200 + 10 g',240,210);c.fillText('d  0.1 g',240,323);c.font='39px sans-serif';c.fillText('POISE BALANCE',240,445);
 });panel(root,[30,32],B.nameplate,cert,'y');
 const coarse=identify(stage.knob(root,B.coarseControl,8,'y'),'fixed',{tag:'balance:knob0'}),fine=identify(stage.knob(root,B.fineControl,8,'y'),'fixed',{tag:'balance:knob1'});
 register('massCoarse',coarse,['turn']);register('massFine',fine,['turn']);
 h.print(root,'COARSE',[35,5],[41,98.8,44],'#edf0df','y');h.print(root,'10 g / detent',[40,4],[41,98.8,36.5],'#edf0df','y');
 h.print(root,'FINE',[30,5],[86,98.8,44],'#edf0df','y');h.print(root,'1 g / rev',[35,4],[86,98.8,36.5],'#edf0df','y');
 return {checkView(kind,view){
  const b=s.balance,local=kind==='coarse'?[B.zeroOffset+b.coarse*6,43,.85]:kind==='fine'?[B.zeroOffset+b.fine,-22,.85]:[146,-35.06,0];
  const point=beamPoint(local,b.angle),p=project(view,point),hit=stage.hit(p.x,p.y),distance=hit?Math.hypot(...hit.point.map((v,i)=>v-point[i])):Infinity;
  if(!(p.x>.015&&p.x<.985&&p.y>.015&&p.y<.985&&distance<.6))throw Error('Native balance '+kind+' not visible: '+JSON.stringify({point,p,distance,view}));
 },update(){
  const b=s.balance;upper.rotation.y=b.angle;panMarks.position.set(...panPosition(b.angle));
  for(const [i,f]of movingBalanceFixtures(b).entries()){moving[i].position.set(...f.pos);if(f.rotationY!==undefined)moving[i].rotation.y=f.rotationY;}
  indices[0].position.x=B.zeroOffset+b.coarse*6;indices[1].position.x=B.zeroOffset+b.fine;
  coarse.quaternion.copy(coarse.userData.baseQuaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-b.coarse*2*Math.PI));
  fine.quaternion.copy(fine.userData.baseQuaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-b.fine/B.finePitch*2*Math.PI));
 }};
}
