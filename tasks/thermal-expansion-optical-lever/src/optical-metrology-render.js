// Physical graduated surfaces only. No answers or reduction instructions.
import {THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {METROLOGY as M,receiverBasis} from './optical-metrology.js';

export function makeFootRules(stage,lever,state) {
 const {box,panel,texture,materials:m}=stage,rules=[];
 for(const r of state.geometry.footRules) {
  const g=new THREE.Group();g.position.set(...r.start);g.rotation.z=Math.atan2(r.direction[1],r.direction[0]);lever.add(g);
  const perpendicular=[-r.direction[1],r.direction[0],0];
  const sign=perpendicular.reduce((s,x,i)=>s+x*r.outward[i],0),width=M.ruleWidthMm,length=r.maxMm-r.minMm;
  const v=sign*M.ruleOffsetMm,mid=(r.maxMm+r.minMm)/2;
  // Non-load-bearing, two-supported engraved veneer. The far clip slides;
  // it adds no axial constraint and does not replace the circular truss.
  // Short leading tabs keep AC and BC physically separate behind C.
  const body=box(g,[length,width,M.ruleThicknessMm],[mid,v,0],m.white);
  body.userData.component='foot-rule-'+r.id;
  const tex=texture(4096,320,c=>{
   const W=c.canvas.width,H=c.canvas.height,px=q=>(q-r.minMm)/length*W,py=y=>(v+width/2-y)/width*H;
   c.fillStyle='#f3efdd';c.fillRect(0,0,W,H);c.strokeStyle=c.fillStyle='#192830';
   c.textAlign='center';c.textBaseline='middle';c.font=(H*1.3/width)+'px sans-serif';
   const edge=v-sign*width/2;
   for(let i=0;i<=2*r.maxMm;i++) {
    const q=i/2,major=i%10===0,integer=i%2===0;
    c.lineWidth=W/length*(major?.065:.045);c.beginPath();c.moveTo(px(q),py(edge));
    c.lineTo(px(q),py(edge+sign*(major?1.7:integer?1.1:.6)));c.stroke();
    if(i%20===0 && q<r.maxMm-5)c.fillText(String(q),px(q),py(edge+sign*3.55));
   }
   c.font=(H*1.0/width)+'px sans-serif';c.fillText(r.id+' / mm',px(r.maxMm-3.5),py(edge+sign*3.55));
  });
  const surface=panel(g,[length,width],[mid,v,M.ruleThicknessMm/2+.004],tex);
  if(surface){surface.castShadow=false;surface.userData.component='foot-rule-face-'+r.id;}
  // One end is fixed; the remaining narrow support ledges are sliding
  // contacts. At <=8-mm intervals they prevent foil sag without constraining
  // the three-foot mechanism or making a second axial specimen contact.
  const ledges=[0,r.lengthMm];
  for(let q=8;q<r.lengthMm;q+=8)ledges.push(q);
  for(const q of ledges)box(g,[.32,M.ruleOffsetMm+3,.12],[q,sign*(M.ruleOffsetMm+3)/2,-.10],m.metal);
  const cursors=[];
  for(const q of [0,r.lengthMm]) {
   // These physical cross-pointers project the actual foot-centre axes onto
   // the side rule; the front/rear feet themselves remain unobscured.
   const index=box(g,[.065,width+.3,.04],[q,v,.075],m.ink);
   index.userData.component='foot-index-'+r.id;
   cursors.push(index);
  }
  rules.push({definition:r,group:g,cursors,body});
 }
 return {audit(){
  lever.updateWorldMatrix(true,true);
  return rules.map(({definition:r,group:g,cursors})=>({id:r.id,
   renderedIndexSeparationMm:cursors[0].getWorldPosition(new THREE.Vector3()).distanceTo(cursors[1].getWorldPosition(new THREE.Vector3())),
   origin:g.localToWorld(new THREE.Vector3(0,0,0)).toArray(),
   end:g.localToWorld(new THREE.Vector3(r.lengthMm,0,0)).toArray()}));
 }};
}

export function makePitchMount(stage,carriage,screen,zeroZ,state) {
 const {box,cylinder,mesh,panel,texture,materials:m}=stage,hw=hardware(stage);
 // Two outboard posts keep the ENTIRE pitched ruler clear at both stops.
 for(const y of [-52,52]) {
  cylinder(carriage,3.2,zeroZ+28-46,[28,y,(zeroZ+28+46)/2],m.steel);
  box(carriage,[26,10,8],[19,y,zeroZ],m.black);
  cylinder(carriage,3,22,[0,Math.sign(y)*43,zeroZ],m.steel,'y');
  const bearing=stage.ring(carriage,3.05,6,6,[0,y,zeroZ],m.black,'z');bearing.rotation.x=Math.PI/2;
 }
 box(carriage,[8,112,7],[28,0,zeroZ+28],m.black);
 box(carriage,[6,8,21],[28,0,zeroZ+14.5],m.black); // recessed laser hanger
 const pivot=[0,-61,zeroZ];
 box(carriage,[66,3,61],[10,-59,zeroZ+8],m.black);
 const face=texture(1056,976,c=>{
  const W=c.canvas.width,H=c.canvas.height,px=x=>(x+23)/66*W,py=z=>(38.5-z)/61*H;
  c.fillStyle='#eeeadd';c.fillRect(0,0,W,H);c.strokeStyle=c.fillStyle='#15252c';
  c.textAlign='center';c.textBaseline='middle';
  for(let deg=-30;deg<=30;deg++) {
   const a=deg*Math.PI/180,major=deg%10===0,mid=deg%5===0;
   const point=r=>[px(-r*Math.sin(a)),py(r*Math.cos(a))];
   const [x0,y0]=point(major?20:mid?22:24),[x1,y1]=point(27);
   c.lineWidth=major?2.8:1.7;c.beginPath();c.moveTo(x0,y0);c.lineTo(x1,y1);c.stroke();
   if(major){const [x,y]=point(32);c.font='44px sans-serif';c.fillText(String(deg),x,y);}
  }
  c.font='50px sans-serif';c.fillText('°',px(-15),py(5));
  c.font='41px sans-serif';c.fillText('°',px(20),py(15));
 });
 const protractor=panel(carriage,[66,61],[10,-60.51,zeroZ+8],face,'y');
 if(protractor){protractor.castShadow=false;protractor.userData.component='receiver-protractor';
  protractor.material.polygonOffset=true;protractor.material.polygonOffsetFactor=-1;protractor.material.polygonOffsetUnits=-4;}
 const pointer=new THREE.Group();pointer.position.set(...pivot);carriage.add(pointer);
 cylinder(pointer,2.7,2,[0,-.6,0],m.steel,'y');
 box(pointer,[.24,.3,26],[0,-1.2,13],m.ink);
 const tipShape=new THREE.Shape();tipShape.moveTo(0,27);tipShape.lineTo(-.8,23);tipShape.lineTo(.8,23);tipShape.closePath();
 const tip=mesh(pointer,new THREE.ShapeGeometry(tipShape),stage.mat('#9c251d'),[0,-1.4,0]);tip.rotation.x=Math.PI/2;
 cylinder(carriage,3,12,[29,-60,zeroZ-9],m.steel,'y');
 const knob=stage.knob(carriage,[29,-65,zeroZ-9],8,'y');stage.register('receiverPitch',knob,['turn']);
 // Real stop pegs bound the sweep of a radial lug; neither stop is zero.
 for(const sign of [-1,1]) {
  const a=sign*(30*Math.PI/180+Math.asin((.8+.12)/18));
  cylinder(carriage,.8,4,[-18*Math.sin(a),-62,zeroZ+18*Math.cos(a)],m.steel,'y');
 }
 function update() {
  const phi=state.controls.receiverPitchDeg,b=receiverBasis(phi);
  screen.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(
   new THREE.Vector3(...b.horizontal),new THREE.Vector3(...b.up),new THREE.Vector3(...b.normal)));
  pointer.rotation.y=-phi*Math.PI/180;
  hw.spin(knob,2*Math.PI*(phi-M.pitchMinDeg)/M.pitchPerTurnDeg);
 }
 return {update,audit(){
  const tip=pointer.localToWorld(new THREE.Vector3(0,0,26)),base=pointer.getWorldPosition(new THREE.Vector3());
  return {renderedPitchDeg:Math.atan2(-(tip.x-base.x),tip.z-base.z)*180/Math.PI,
   rulerNormal:new THREE.Vector3(0,0,1).applyQuaternion(screen.quaternion).toArray()};
 }};
}
