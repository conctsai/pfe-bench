import {THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G} from './geometry.js';
import {beamHeightMM, getOpticalFlux} from './ray-optics.js';

const v = a => new THREE.Vector3(...a);

// Exact finite off-axis paraboloid about its optical pole. A collimated bundle
// from the grating is reflected to the slit focus; collimation is reciprocal.
function paraboloid(radius, distance, s, c) {
 const positions=[0,0,0], normals=[0,-1,0], indices=[];
 const rings=24, sectors=96;
 for(let i=1;i<=rings;i++) for(let j=0;j<sectors;j++) {
  const r=radius*i/rings, a=2*Math.PI*j/sectors;
  const x=r*Math.cos(a), z=r*Math.sin(a);
  const A=s*s, B=4*distance*c-2*s*c*x, C=c*c*x*x+z*z;
  const y=-2*C/(B+Math.sqrt(B*B-4*A*C));
  positions.push(x,y,z);
  const n=new THREE.Vector3(distance*s-x,-distance*c-y,-z).normalize()
   .sub(new THREE.Vector3(s,c,0)).normalize();
  normals.push(n.x,n.y,n.z);
 }
 for(let j=0;j<sectors;j++) indices.push(0,1+j,1+(j+1)%sectors);
 for(let i=1;i<rings;i++) for(let j=0;j<sectors;j++) {
  const a=1+(i-1)*sectors+j, b=1+(i-1)*sectors+(j+1)%sectors;
  const c0=a+sectors, d=b+sectors;
  indices.push(a,c0,d,a,d,b);
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
 geometry.setIndex(indices); geometry.computeBoundingSphere();
 return geometry;
}

// Double-bevel knife edge: the calibrated minimum opening is at Y=0,
// while both faces clear the real illumination/collection numerical aperture.
function knifeGeometry(sign,width,height,depth,bevel) {
 let points=[[-width/2,0],[-width/2+bevel,-depth/2],[width/2,-depth/2],
  [width/2,depth/2],[-width/2+bevel,depth/2]].map(([x,y])=>[sign*x,y]);
 if(sign<0) points=points.reverse();
 const shape=new THREE.Shape(); shape.moveTo(...points[0]);
 for(const p of points.slice(1)) shape.lineTo(...p);
 shape.closePath();
 const geometry=new THREE.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false,steps:1});
 geometry.translate(0,0,-height/2); geometry.computeBoundingBox();
 return geometry;
}

export function buildOptics(stage, state) {
 const {root,box,cylinder,mesh,materials:m}=stage, hw=hardware(stage);
 const optical=new THREE.Group(); optical.name='optical-train'; root.add(optical);
 const blue=stage.mat('#244e64',.55,.32), pale=stage.mat('#cbd7d9',.5,.37);
 const brass=stage.mat('#b79751',.7,.3);
 const bladeFinish=stage.mat('#c6ccd1',.25,.68); // satin ground steel, readable against the real air gap
 const lamp=stage.mat('#fff0c3',0,.7); lamp.emissive.set('#fff0c3');
 const unknownLamp=lamp.clone(), detector=lamp.clone();
 const [cx,cy,cz]=G.housing.center, [w,h,d]=G.housing.size, wall=G.housing.wall;
 const bottom=cz-d/2, top=cz+d/2;
 box(optical,[w,h,4],[cx,cy,bottom+2],m.black).name='optical-floor';
 for(const sign of [-1,1]) {
  box(optical,[wall,h,d-4],[cx+sign*(w-wall)/2,cy,cz+2],blue);
  box(optical,[w-2*wall,wall,d-4],[cx,cy+sign*(h-wall)/2,cz+2],blue);
 }
 for(const x of [cx-w/2+15,cx+w/2-15]) for(const y of [cy-h/2+15,cy+h/2-15])
  cylinder(optical,7,bottom,[x,y,bottom/2],m.rubber);

 // Two inspection apertures over the REAL vertical slit planes; the mirrors
 // and grating stay under the central opaque roof. No detached roof slits.
 const se=G.slits.entrance.center, sx=G.slits.exit.center;
 const xs=[cx-w/2,se[0]-55,se[0]+55,sx[0]-55,sx[0]+55,cx+w/2];
 const ys=[cy-h/2,se[1]-70,se[1]+70,cy+h/2];
 for(let i=0;i<xs.length-1;i++) for(let j=0;j<ys.length-1;j++) {
  if(j===1 && (i===1 || i===3)) continue;
  const part=box(optical,[xs[i+1]-xs[i],ys[j+1]-ys[j],3],
   [(xs[i+1]+xs[i])/2,(ys[j+1]+ys[j])/2,top+1.5],pale);
  part.name='optical-roof';
 }
 hw.print(optical,'CZERNY–TURNER  /  1200 lines/mm',[240,9],[cx,257,top+3.2]);
 hw.print(optical,'FOCAL DISTANCE  100 mm',[180,8],[cx,239,top+3.2]);
 for(const [name,slit] of [['ENTRANCE',G.slits.entrance],['EXIT',G.slits.exit]])
  hw.print(optical,name,[58,7],[slit.center[0],slit.center[1]-80,top+3.2]);
 for(const x of [cx-w/2+9,cx+w/2-9]) for(const y of [cy-h/2+9,cy+h/2-9])
  stage.bolt(optical,[x,y,top+3.6],1.9);

 function mirror(name,pole,focus) {
  const towardGrating=v(G.grating.center).sub(v(pole)).normalize();
  const towardFocus=v(focus).sub(v(pole)).normalize();
  const normal=towardGrating.clone().add(towardFocus).normalize();
  const angle=Math.atan2(normal.x,-normal.y);
  const localX=new THREE.Vector3(Math.cos(angle),Math.sin(angle),0);
  const c=normal.dot(towardFocus), s=localX.dot(towardFocus);
  const g=new THREE.Group(); optical.add(g); g.position.set(...pole); g.rotation.z=angle;
  g.name=name+'-mount';
  const face=mesh(g,paraboloid(G.mirrors.diameter/2,G.focalMM,s,c),m.steel);
  face.name=name+'-surface';
  cylinder(g,G.mirrors.diameter/2+1,G.mirrors.thickness,[0,2,0],m.black,'y');
  cylinder(g,2,65,[0,3,-43],m.metal);
  box(g,[22,20,4],[0,3,bottom+6-pole[2]],m.black);
 }
 mirror('collimator',G.mirrors.collimator,G.slits.entrance.center);
 mirror('camera',G.mirrors.camera,G.slits.exit.center);

 // The modeled 14 mm collimated pupil is a real clear bore, not an oversized
 // hidden beam. Its support stays below the illuminated aperture.
 const stop=new THREE.Group(); optical.add(stop); stop.name='collimated-pupil';
 stop.position.copy(v(G.mirrors.collimator).add(v(G.grating.center)).multiplyScalar(.5));
 stop.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),
  v(G.grating.center).sub(v(G.mirrors.collimator)).normalize());
 stage.ring(stop,G.grating.beamDiameter/2,G.grating.beamDiameter/2+2,1,[0,0,0],m.black,'z');
 cylinder(optical,2,64,[stop.position.x,stop.position.y,46],m.metal);
 box(optical,[20,15,4],[stop.position.x,stop.position.y,bottom+6],m.black);

 const grating=new THREE.Group(); optical.add(grating);
 grating.name='grating-mount'; grating.position.set(...G.grating.center);
 const gr=G.grating;
 box(grating,[gr.width,gr.thickness,gr.height],[0,gr.thickness/2,0],m.black);
 const surface=mesh(grating,new THREE.PlaneGeometry(gr.width,gr.height),m.steel);
 surface.rotation.x=Math.PI/2; surface.name='grating-surface';
 surface.userData.opticalOnly=true;
 for(let i=0;i<35;i++) box(grating,[.08,.04,gr.height-.8],
  [-gr.width/2+.4+i*(gr.width-.8)/34,-.03,0],brass);
 cylinder(optical,gr.clearRotationRadius,5,[gr.center[0],gr.center[1],bottom+6],m.black);
 cylinder(optical,4,60.5,[gr.center[0],gr.center[1],44.75],m.metal);

 const jawPairs=[], illumination=[];
 function beamPatch(blade,sign) {
  const faceWidth=G.slits.jaw.width-G.slits.jaw.bevelMM, shift=sign*G.slits.jaw.bevelMM/2;
  const tex=stage.texture(160,1024,()=>{});
  const p=stage.panel(blade,[faceWidth,G.slits.jaw.height],[shift,1.511,0],tex,'y');
  if(p) {p.scale.x=-1;p.material.transparent=true;p.material.depthWrite=false;p.castShadow=false;p.userData.ignoreRay=true;}
  let prior='';
  return ()=>{
   const key=[state.power,beamHeightMM(state),blade.position.x].join(':');
   if(!tex || prior===key) return; prior=key;
   const c=tex.canvas.getContext('2d'); c.clearRect(0,0,160,1024);
   if(state.power) {
    const left=Math.max(0,Math.min(160,160*(.5+(blade.position.x+shift-2.5)/faceWidth)));
    const right=Math.max(0,Math.min(160,160*(.5+(blade.position.x+shift+2.5)/faceWidth)));
    for(let y=0;y<1024;y++) {
     const z=(.5-(y+.5)/1024)*G.slits.jaw.height;
     const intensity=Math.exp(-.5*((z-beamHeightMM(state))/G.launch.sigmaZMM)**2);
     if(intensity<.001) continue;
     c.fillStyle=`rgba(255,246,191,${.97*intensity})`; c.fillRect(left,y,right-left,1);
    }
   }
   tex.texture.needsUpdate=true;
  };
 }
 function ruler(blade) {
  for(let j=-49;j<=49;j++) {
   const major=j%10===0, len=j===0?1.3:major?.7:.35;
   box(blade,[len,.014,.035],[3.1-len/2,1.53,j*.2],m.ink);
   if(major) {
    const p=hw.print(blade,String(j*.2),[1.5,.95],[1.2,1.54,j*.2],'#18232a','y');
    if(p) p.scale.x=-1;
   }
  }
  const p=hw.print(blade,'mm',[1.9,.95],[1.4,1.54,9.25],'#18232a','y');
  if(p) p.scale.x=-1;
 }

 for(const [name,spec] of [['entrance',G.slits.entrance],['exit',G.slits.exit]]) {
  const g=new THREE.Group(); optical.add(g); g.name=name+'-slit-plane';
  g.position.set(...spec.center); g.rotation.z=Math.atan2(spec.across[1],spec.across[0]);
  const f=G.slits.frame, jaw=G.slits.jaw;
  const side=(f.width-f.innerWidth)/2, rim=(f.height-f.innerHeight)/2;
  for(const sign of [-1,1]) {
   const sideFrame=box(g,[side,f.depth,f.height],[sign*(f.innerWidth+side)/2,-3,0],m.black);
   sideFrame.name=name+'-side-frame-'+sign;
   // Recessed inner lips close the outer blade/frame strips. Their front at
   // Y=-1.9 clears the blade back at -1.5; the x=9.5 edge joins the frame.
   const cover=G.slits.sideCover, outer=f.innerWidth/2;
   const lip=box(g,[outer-cover.innerX,cover.depth,f.height],
    [sign*(outer+cover.innerX)/2,cover.centerY,0],m.black);
   lip.name=name+'-side-cover-'+sign;
   box(g,[f.innerWidth,f.depth,rim],[0,-3,sign*(f.innerHeight+rim)/2],m.black);
   cylinder(g,.8,24,[0,3.9,sign*13.5],brass,'x');
   // Fixed top/bottom knife edges define the same 20 mm high optical aperture
   // used by the radiance integral; no open strips above the moving blades.
   const verticalStock=(f.height-jaw.height)/2;
   const baffle=mesh(g,knifeGeometry(-sign,verticalStock,f.width,jaw.depth,jaw.bevelMM),m.black,
    [0,0,sign*(jaw.height+verticalStock)/2]);
   baffle.rotation.y=Math.PI/2; baffle.name=name+'-height-knife';
   // Surrounding light-tight bulkhead blocks an input moved beyond the frame.
   box(g,[80,2,(80-f.height)/2],[0,-5,sign*(80+f.height)/4],m.black);
   box(g,[(80-f.width)/2,2,f.height],[sign*(80+f.width)/4,-5,0],m.black);
  }
  const pair=[-1,1].map(sign=>{
   const blade=mesh(g,knifeGeometry(sign,jaw.width,jaw.height,jaw.depth,jaw.bevelMM),bladeFinish,
    [sign*(jaw.width+state.slitMM)/2,0,0]);
   blade.name=name+'-jaw-'+(sign<0?'left':'right');
   if(name==='entrance') {
    illumination.push(beamPatch(blade,sign));
    if(sign>0) ruler(blade);
   }
   return {jaw:blade,sign};
  });
  jawPairs.push(pair);
  for(const x of [-12,12]) {
   cylinder(g,1.5,62,[x,0,-42],m.metal);
   box(g,[7,13,4],[x,0,bottom+6-spec.center[2]],m.black);
  }
 }

 // Two real launch ports share a translation stage. The input switch changes
 // which port emits; it does not magically move a source onto the optical axis.
 const launch=new THREE.Group(); optical.add(launch); launch.position.set(...G.sourceCenter);
 launch.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v(G.slits.entrance.beam));
 for(const x of [-11.5,11.5]) cylinder(launch,1.2,110,[x,-7,-16],m.metal);
 box(launch,[31,30,4],[0,-4,bottom+6-G.sourceCenter[2]],m.black);
 const carriage=new THREE.Group(); launch.add(carriage); carriage.name='launch-carriage';
 box(carriage,[18,26,32],[0,0,4.5],m.black);
 for(const x of [-11.5,11.5]) stage.ring(carriage,1.25,3.2,6,[x,-7,4.5],m.black,'z');
 for(const [name,z,material] of [['Hg',0,lamp],['UNK',G.launch.separationMM,unknownLamp]]) {
  cylinder(carriage,3.5,1.2,[0,13,z],m.metal,'y');
  const p=cylinder(carriage,2.5,.2,[0,13.7,z],material,'y');
  p.name=name==='Hg'?'lamp-aperture':'unknown-aperture';
  const label=hw.print(carriage,name,[5,1.8],[6,13.75,z],'#e4e9e9','y');
  if(label) label.scale.x=-1;
 }
 const head=new THREE.Group(); optical.add(head); head.position.set(...G.detectorCenter);
 head.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v(G.slits.exit.beam));
 cylinder(head,18,22,[0,0,0],m.black,'y');
 const face=cylinder(head,G.detectorApertureRadiusMM,.2,[0,-11.2,0],detector,'y');
 face.name='photodetector-aperture';
 for(const t of [-7,-3,1,5]) cylinder(head,19,1.4,[0,t,0],blue,'y');
 cylinder(optical,2.5,54,[G.detectorCenter[0],G.detectorCenter[1],42],m.metal);
 box(optical,[22,25,4],[G.detectorCenter[0],G.detectorCenter[1],bottom+6],m.black);
 let minGap=Infinity;
 function update(phi) {
  grating.rotation.z=phi;
  for(const pair of jawPairs) {
   for(const item of pair) item.jaw.position.x=item.sign*(G.slits.jaw.width+state.slitMM)/2;
   minGap=Math.min(minGap,pair[1].jaw.position.x-pair[0].jaw.position.x-G.slits.jaw.width);
  }
  carriage.position.z=state.heightMM ?? 0;
  for(const update of illumination) update();
  lamp.emissiveIntensity=state.power && state.source==='reference' ? .7 : 0;
  unknownLamp.emissiveIntensity=state.power && state.source==='unknown' ? .7 : 0;
  detector.emissiveIntensity=state.power ? getOpticalFlux(state)*.009 : 0;
 }
 return {update,jawPairs,grating,root:optical,audit:()=>({minimumGapMM:minGap})};
}
