import {THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {BALANCE,PAN,massFixtures,standardParts,panGeometry} from './mass-geometry.js';
import {COARSE_CG_Z,FINE_CG_Z,TRIM_ARM_MM} from './mass-physics.js';
import {quaternion} from './geometry.js';

export function makeMassRenderer(st,world,makePart){
  const {root,box,cylinder,mesh,panel,texture,register,materials:m}=st,h=hardware(st),b=BALANCE,s=world.state;
  const brass=new THREE.MeshStandardMaterial({color:'#b8954d',metalness:.7,roughness:.4});
  const glass=new THREE.MeshBasicMaterial({color:'#cfedf0',transparent:true,opacity:.10,depthWrite:false});
  const parts=massFixtures();
  for(const f of parts)if(!f.hidden&&!f.internal&&f.id!=='massPan')makePart(root,f);
  function enclosure(f){
    const [w,d,hg]=f.size,[x,y,z]=f.pos;
    box(root,[w,.8,hg],[x,y+d/2-.4,z],m.blue);
    for(const sign of [-1,1]){
      box(root,[w,d,1],[x,y,z+sign*(hg/2-.5)],m.blue);
      box(root,[1,d,hg],[x+sign*(w/2-.5),y,z],m.blue);
    }
    const g=box(root,[w-2,.2,hg-2],[x,y-d/2+.1,z],glass);g.castShadow=false;g.receiveShadow=false;
  }
  for(const id of ['massGuard','massCoarseCase','massFineCase','massTrimCase'])enclosure(parts.find(f=>f.id===id));
  const pan=new THREE.Group();root.add(pan);
  cylinder(pan,PAN.r,1.69,[0,0,-3-.845],m.metal);
  cylinder(pan,PAN.r,3,[0,0,-1.5],new THREE.MeshStandardMaterial({color:'#d7cbb4',roughness:.95}));
  const post=makePart(root,parts.find(f=>f.id==='massPost'));
  const arms=[];
  for(const z of [23,33]){
    const a=new THREE.Group();root.add(a);a.position.set(b.pivotX,b.y,z);
    box(a,[b.loadArm,6,4],[-b.loadArm/2,0,0],m.metal);arms.push(a);
  }
  h.print(root,'MASS COMPARATOR',[130,6],[-270,-180.1,7],'#e6edf2','y');
  h.print(root,'INSULATED PAN',[60,4],[-321,-175.1,43],'#e6edf2','y');
  h.print(root,'COARSE  10 g/rev',[48,5],[-204,-181.1,47],'#edf3ee','y');
  h.print(root,'FINE  0.1 g/rev',[48,5],[-137,-181.1,47],'#edf3ee','y');
  const coarseKnob=st.knob(root,b.coarseKnob,10,'y'),fineKnob=st.knob(root,b.fineKnob,10,'y');
  register('massCoarse',coarseKnob,['turn']);register('massFine',fineKnob,['turn']);

  function track(fine){
    const g=new THREE.Group();root.add(g);g.position.set(b.pivotX,b.y,fine?b.fineZ:b.coarseZ);
    const front=fine?-11.5:-16.5,zc=fine?-3.5:-11;
    const tex=texture(1120,140,c=>{
      c.fillStyle='#f4f0dc';c.fillRect(0,0,1120,140);c.strokeStyle='#243635';c.fillStyle='#243635';
      for(let i=0;i<=100;i++){
        const x=60+10*i;c.lineWidth=i%10?1.5:2.8;c.beginPath();c.moveTo(x,14);c.lineTo(x,i%10?42:66);c.stroke();
        if(i%10===0){c.font='32px sans-serif';c.textAlign='center';c.fillText(fine?(i/100).toFixed(1):String(i),x,118);}
      }
      c.textAlign='left';c.font='28px sans-serif';c.fillText('g',9,108);
    });
    panel(g,[112,fine?11:12],[50,front,zc],tex,'y');
    const rider=new THREE.Group();g.add(rider);
    box(rider,fine?[5,5,4.72]:[18,26,25.2],[0,0,fine?FINE_CG_Z:COARSE_CG_Z],brass);
    const tip=fine?.9:-6.2,half=fine?1.3:1.8,height=fine?2.7:4;
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute([-half,front-.15,tip+height,half,front-.15,tip+height,0,front-.15,tip],3));
    geo.computeVertexNormals();
    const marker=mesh(rider,geo,new THREE.MeshBasicMaterial({color:'#a54329',side:THREE.DoubleSide}));marker.castShadow=false;
    return {g,rider};
  }
  const coarse=track(false),fine=track(true),trim=new THREE.Group();root.add(trim);trim.position.set(b.pivotX,-119,33);
  cylinder(trim,5,18,[TRIM_ARM_MM,0,0],brass);

  const faceY=b.gauge[1]-12-.05,gx=b.gauge[0],gz=b.gauge[2];
  const dial=texture(600,650,c=>{
    c.fillStyle='#f4f0dc';c.fillRect(0,0,600,650);c.fillStyle='#243635';c.strokeStyle='#243635';
    c.textAlign='center';c.font='600 40px sans-serif';c.fillText('NULL',300,55);
    const cy=416,scale=13;
    for(let n=-10;n<=10;n++){
      const d=n/2,a=d*Math.PI/20,r1=n%2?17.1:16.8,r2=19.2;
      c.lineWidth=n%2?1.6:2.8;c.beginPath();
      c.moveTo(300+r1*scale*Math.sin(a),cy-r1*scale*Math.cos(a));
      c.lineTo(300+r2*scale*Math.sin(a),cy-r2*scale*Math.cos(a));c.stroke();
      if(n%2===0){c.font='30px sans-serif';c.fillText(d===0?'0':String(d),300+22*scale*Math.sin(a),cy-22*scale*Math.cos(a));}
    }
    c.font='21px sans-serif';c.fillText('PICKUP  /  0.1 DIV',300,552);
    c.font='28px sans-serif';c.fillText('LIMIT',95,619);c.fillText('CONTACT',370,619);
  });
  panel(root,[46,50],[gx,faceY,gz],dial,'y');
  const needle=new THREE.Group();root.add(needle);needle.position.set(gx,faceY-.15,99);
  box(needle,[.25,.3,17.5],[0,0,8.75],m.ink);
  cylinder(root,1.1,.7,[gx,faceY-.25,99],m.ink,'y');
  const contactLed=new THREE.MeshStandardMaterial({color:'#24372c',emissive:'#000000'});
  cylinder(root,1.5,1,[gx+20,faceY-.3,84],contactLed,'y');
  const limitLed=new THREE.MeshStandardMaterial({color:'#3b291b',emissive:'#000000'});
  cylinder(root,1.5,1,[gx-7,faceY-.3,84],limitLed,'y');

  // Electronic displacement pickup with an analog repeater. Both are driven
  // by the SAME digitized indication as the native reference facade.
  const nullTex=texture(440,100,()=>{});
  panel(root,[34,7.7],[gx,faceY-.4,94],nullTex,'y');
  let nullLast='';
  const standard=new THREE.Group();root.add(standard);
  for(const f of standardParts())makePart(standard,f);
  h.print(standard,`${(world.standardCertificate().mass*1000).toFixed(2)} g`,[16,4],[0,-3,20.43],'#263c33');
  register('standard',standard,['pick']);

  return {update(){
    const p=panGeometry(s.balance.offset),r=world.balanceReading();
    pan.position.set(p.x,p.y,p.top);post.position.set(p.x,p.y,36.655+s.balance.offset);
    for(const a of arms)a.rotation.y=p.angle;
    coarse.g.rotation.y=p.angle;fine.g.rotation.y=p.angle;trim.rotation.y=p.angle;
    coarse.rider.position.x=s.balance.coarse;fine.rider.position.x=100*s.balance.fine;
    needle.rotation.y=r.division*Math.PI/20;
    const text=(r.division>=0?'+':'')+r.division.toFixed(1);
    if(nullTex&&text!==nullLast){
      nullLast=text;const c=nullTex.canvas.getContext('2d');
      c.fillStyle='#10272a';c.fillRect(0,0,440,100);
      c.fillStyle='#b8efd3';c.font='600 72px monospace';c.textAlign='center';
      c.fillText(text,220,77,418);nullTex.texture.needsUpdate=true;
    }
    h.spin(coarseKnob,-s.balance.coarse/10*2*Math.PI);h.spin(fineKnob,-s.balance.fine/.1*2*Math.PI);
    contactLed.emissive.set(r.contact?'#e74026':'#000000');
    limitLed.emissive.set(r.overrange?'#d37a22':'#000000');
    const q=s.standardPose;standard.position.set(q.x,q.y,q.z);standard.quaternion.copy(quaternion(q));
  }};
}
