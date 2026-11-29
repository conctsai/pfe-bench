import {THREE,createStage,project} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G} from './geometry.js';
import {T,volumeL,filmHeightMm,referencePressurePa} from './throughput-geometry.js';
import {measureMechanicalSweeps} from './render.js';

export function makeThroughputRenderer(canvas,state,renderSize=[1280,720],read) {
 const s=createStage(canvas,{renderSize}),h=hardware(s);
 const {root,box,cylinder,ring,materials:m}=s,c=T.chamber;
 const teal=s.mat('#275767',.45,.38),ivory=s.mat('#e6e3ce',.1,.62),brass=s.mat('#cfa34b',.65,.32);
 const green=s.mat('#3f9d73',.2,.45),red=s.mat('#a94736',.2,.45),amber=s.mat('#d7a036',.3,.4);
 const violet=s.mat('#923c8f',.1,.32),off=s.mat('#3c4744',.1,.7);
 const label=(text,size,pos,color='#23383e',axis='z')=>h.print(root,text,size,pos,color,axis);
 const groups=[],contracts=[],displays=[];
 function contract(mesh,spec){contracts.push({mesh,...spec});return mesh;}
 function face(size,pos,draw,axis='z') {
  const tex=s.texture(1440,Math.round(1440*size[1]/size[0]),draw);
  const p=s.panel(root,size,pos,tex,axis);if(p)p.castShadow=false;
  return tex;
 }
 function boredBox(size,pos,boreRadius,material) {
  const [w,d,ht]=size,shape=new THREE.Shape();
  shape.moveTo(-w/2,-d/2);shape.lineTo(w/2,-d/2);shape.lineTo(w/2,d/2);shape.lineTo(-w/2,d/2);shape.closePath();
  const hole=new THREE.Path();hole.absarc(0,0,boreRadius,0,2*Math.PI,true);shape.holes.push(hole);
  const geo=new THREE.ExtrudeGeometry(shape,{depth:ht,bevelEnabled:false,curveSegments:64});geo.translate(0,0,-ht/2);
  return contract(s.mesh(root,geo,material,pos),{kind:'bored-box',center:pos,size,boreRadius});
 }
 function knob(id,body,vm) {
  const q=T.controls[id];
  if(id==='valve') {
   boredBox([76,72,80],body,vm.boreRadius,m.metal);
   boredBox([92,86,6],[body[0],body[1],body[2]+41],vm.boreRadius,teal);
  } else {
   boredBox([60,67,16],[q[0],q[1],q[2]-14],vm.boreRadius,teal);
   ring(root,vm.boreRadius,vm.housingRadius,25,[q[0],q[1],q[2]-23],brass,'z');
   cylinder(root,7,q[2]-26,[q[0],q[1]-20,(q[2]-26)/2+4],m.metal);
   box(root,[26,26,4],[q[0],q[1]-20,2],m.black);
  }
  const k=h.dialKnob(root,q,vm.knobRadius);
  contract(cylinder(k,vm.shaftRadius,vm.shaftLength,[0,0,vm.shaftOffsetZ],brass),
   {kind:'shaft',center:[q[0],q[1],q[2]+vm.shaftOffsetZ],radius:vm.shaftRadius,height:vm.shaftLength});
  contract(k.children[0],{kind:'knob',center:q,radius:vm.knobRadius,height:7});
  groups.push({id,object:k,center:q,kind:'rotary',travel:[0,4]});s.register(id,k,['turn']);
  return k;
 }
 function housing(l) {
  h.housing(root,l.size,l.center,teal,8);
  box(root,[l.size[0]-6,l.size[1]-6,2],[l.center[0],l.center[1],l.top],ivory);
  const gap=l.center[2]-l.size[2]/2-6;
  if(gap>0)for(const dx of [-l.size[0]/2+12,l.size[0]/2-12])for(const dy of [-l.size[1]/2+12,l.size[1]/2-12])
   cylinder(root,7,gap,[l.center[0]+dx,l.center[1]+dy,gap/2],m.rubber);
 }
 function button(id,text,color,top) {
  const q=T.controls[id],b=G.mechanics.button,center=[q[0],q[1],q[2]+b.bezelOffsetZ];
  contract(ring(root,b.bezelInner,b.bezelOuter,b.bezelHeight,center,m.metal,'z'),
   {kind:'bezel',center,radius:b.bezelOuter,boreRadius:b.bezelInner,height:b.bezelHeight});
  const cap=contract(cylinder(root,b.radius,b.height,q,color),{kind:'button',center:q,radius:b.radius,height:b.height});
  groups.push({id,object:cap,center:q,kind:'plunger',travel:[0,b.strokeMm]});s.register(id,cap,['press']);
  label(text,[112,9],[q[0],q[1]-17,top+1.3]);return cap;
 }
 box(root,T.deck.size,T.deck.center,m.bench);
 for(const x of [70,1225])for(const y of [-250,288])cylinder(root,16,12,[x,y,-30],m.rubber);
 // Independently supported vessel, gate, conductance cartridge and dry pump.
 ring(root,c.innerRadius,c.innerRadius+c.wall,c.length,c.center,m.metal,'z');
 for(const sign of [-1,1]) {
  const z=c.center[2]+sign*(c.length/2+6);
  cylinder(root,c.flangeRadius,12,[c.center[0],c.center[1],z],m.steel);
  for(let i=0;i<12;i++)s.bolt(root,[c.center[0]+101*Math.cos(i*Math.PI/6),c.center[1]+101*Math.sin(i*Math.PI/6),z+sign*6.8],4);
 }
 box(root,[222,218,12],[578,130,61],teal);
 for(const x of [510,646])for(const y of [66,194])cylinder(root,9,55,[x,y,27.5],m.black);
 const pp=T.plate.center;
 label('12.000 Pa',[78,13],[pp[0],pp[1]-.3,pp[2]],'#23383e','y');
 for(const [a,b] of [[674,797],[873,1047]]) {
  cylinder(root,16,b-a,[(a+b)/2,130,160],m.steel,'x');
  for(const x of [a+5,b-5])cylinder(root,26,7,[x,130,160],m.metal,'x');
 }
 for(let i=0;i<9;i++)cylinder(root,19,2.4,[889+i*6,130,160],m.metal,'x');
 cylinder(root,24,30,[990,130,160],brass,'x');
 const gate=knob('valve',T.valveBody,G.mechanics.valve),inlet=knob('inlet',null,G.mechanics.inlet);
 label('V1',[40,11],[835,100,204.2],'#e6eee0');
 label('V2',[30,9],[394,40,162.3],'#e6eee0');
 h.cable(root,state.coupled?[[394,67,136],[443,67,128],[448,18,128],[448,18,38],[471,18,38],[471,18,128],[475,109,137],[492,120,152]]:
  [[394,67,136],[443,67,128],[475,109,137],[492,120,152]],brass,4);
 if(state.coupled) {
  ring(root,13,22,100,[458,18,83],m.steel,'z');
  for(const z of [34,132])cylinder(root,26,5,[458,18,z],brass);
  label('233 K',[44,8],[458,-8.2,86],'#23383e','y');
 }
 cylinder(root,8,42,[443,67,128],m.metal,'x');
 box(root,[180,242,16],[1100,130,12],m.black);
 box(root,[72,104,84],[1059,130,66],teal);
 cylinder(root,40,146,[1126,150,98],teal,'y');
 for(let i=0;i<10;i++)cylinder(root,43,3,[1126,87+i*14,98],m.black,'y');
 cylinder(root,16,56,[1047,130,132],m.steel);cylinder(root,10,36,[1059,172,123],brass);
 label('P1',[40,13],[1100,64,63],'#dfede4','y');
 cylinder(root,12,32,[578,130,331],m.steel);cylinder(root,29,39,[578,130,356],m.metal);
 label('CDG 100 Pa',[58,10],[578,130,376.2]);
 h.cable(root,[[600,130,358],[642,253,344],[754,278,94],[1200,278,72],[1200,-20,75],[1130,-96,80]],m.rubber,3);
 if(state.nonideal) {
  box(root,[306,80,8],[908,18,4],teal);
  for(const [i,x] of (state.coupled?[790,868,948,1026]:[810,908,1006]).entries()) {
   cylinder(root,24,74,[x,22,45],m.metal);
   for(const z of [17,29,41,53,65,77])ring(root,23,27,3,[x,22,z],m.steel,'z');
   cylinder(root,21,5,[x,22,84.5],brass);
   cylinder(root,16,8,[x,22,91],i?m.black:m.steel);
   label(referencePressurePa(i).toFixed(3)+' Pa',[39,8],[x,22,96.2]);
   h.cable(root,[[x,45,45],[x,56,45],[760,56,45]],brass,2);
  }
  h.cable(root,[[760,56,45],[727,70,45],[727,70,399],[578,130,399],[578,130,379]],brass,2);
 }
 if(state.coupled) {
  const a=T.side,[x,y,z]=a.center;
  ring(root,a.innerRadius,a.innerRadius+a.wall,a.length,a.center,m.metal,'z');
  for(const sign of [-1,1]) {
   const zz=z+sign*(a.length/2+5);
   cylinder(root,a.flangeRadius,10,[x,y,zz],m.steel);
   for(let i=0;i<12;i++)s.bolt(root,[x+85*Math.cos(i*Math.PI/6),y+85*Math.sin(i*Math.PI/6),zz+sign*5.8],3.5);
  }
  box(root,[184,176,8],[x,y,47],teal);
  for(const xx of [x-55,x+55])for(const yy of [y-53,y+53])cylinder(root,7,39,[xx,yy,23.5],m.black);
  cylinder(root,8,18,[x,y,316],brass);
  h.cable(root,[[x,y,326],[420,240,346],[520,240,346],[578,130,399]],brass,3);
  cylinder(root,7,42,[420,240,346],m.metal,'x');
  cylinder(root,8,28,[349,200,336],m.metal);
  h.cable(root,[[349,200,350],[265,255,350],[242,255,25],[430,-76,25],[548,-80,80]],m.rubber,2);
  cylinder(root,15,22,[486,100,259],brass,'x');
  h.cable(root,[[475,100,259],[450,112,259],[442,112,35],[455,-60,35],[548,-80,86]],m.rubber,2);
 }
 // Primary volumeter. Air enters below a wetted film and is drawn UP the bore.
 // The film itself translates; neither a moving ruler nor a scripted trace is used.
 box(root,[176,8,262],[245,55,211],ivory);
 for(const x of [170,320]){box(root,[15,15,80],[x,58,40],teal);box(root,[38,40,4],[x,58,2],m.black);}
 const [fx,fy,fz]=T.tubeOrigin,H=T.tubeTravelMm;
 const glass=s.mat('#a5dce8',.02,.15);glass.transparent=true;glass.opacity=.23;glass.depthWrite=false;
 // The membrane seals the SAME 4 mm bore used in primary volumetry. A fine
 // glass tessellation bounds the mesh chord/contact error below 0.1 micrometre;
 // the sweep audit reports that nonzero bound rather than inventing a gap.
 const tubeShape=new THREE.Shape();tubeShape.absarc(0,0,6,0,2*Math.PI,false);
 const tubeHole=new THREE.Path();tubeHole.absarc(0,0,T.boreRadiusMm,0,2*Math.PI,true);tubeShape.holes.push(tubeHole);
 const tubeGeometry=new THREE.ExtrudeGeometry(tubeShape,{depth:H+10,bevelEnabled:false,curveSegments:256});tubeGeometry.translate(0,0,-(H+10)/2);
 const tube=contract(s.mesh(root,tubeGeometry,glass,[fx,fy,fz+H/2]),
  {kind:'glass-bore',center:[fx,fy,fz+H/2],radius:6,boreRadius:T.boreRadiusMm,height:H+10});
 tube.castShadow=false;
 cylinder(root,12,8,[fx,fy,fz-7],brass);cylinder(root,10,8,[fx,fy,fz+H+7],brass);
 ring(root,5,9,14,[fx,fy,fz-18],m.metal,'z');
 // The ruler face is coplanar with the film axis, not on the rear board.
 // This removes scale parallax without changing any optical-gate positions.
 box(root,[76,2,H+16],[260,29,fz+H/2],ivory);
 for(const z of [fz-7,fz+H+7])cylinder(root,3,22,[287,41,z],m.metal,'y');
 // The two engraved marks are visual volume references, without sensors.
 for(const [id,height] of [['A',T.gateAMm],['B',T.gateBMm]])
  label(id,[9,8],[265,27.7,fz+height],'#23383e','y');
 // Ruler ticks use dV=A dz, including minor divisions at 0.1 mL.
 for(let i=0;i<=50;i++) {
  const z=fz+filmHeightMm(i/10),major=i%10===0;
  box(root,[major?13:6,.25,.35],[234,27.8,z],m.ink);
  if(major)label(String(i/10),[9,7],[246,27.7,z],'#23383e','y');
 }
 label('mL',[20,9],[280,27.7,fz+H+3],'#23383e','y');
 if(state.coupled) {
  ring(root,12,16,45,[128,26,131],m.steel,'z');
  for(const z of [105,158])cylinder(root,20,7,[128,26,z],brass);
  ring(root,3,6,58,[128,26,136],m.metal,'z');
  label('190 K',[42,8],[128,5.5,135],'#23383e','y');
  h.cable(root,[[128,26,165],[152,26,165],[171,26,146],[192,25,146]],brass,2);
  h.cable(root,[[128,26,101],[106,26,82],[106,-35,48],[156,-43,54]],m.rubber,2);
 }
 // Rigid feed tubing clears the board edge and the complete V2 wheel sweep.
 h.cable(root,[[fx,fy,fz+H+12],[222,4,263],[322,4,263],[349,4,247],[352,4,135],[376,82,133],[394,67,133]],brass,3);
 h.cable(root,[[192,25,146],[151,0,99],[156,-43,54],[215,-37,56]],m.rubber,2);
 const film=contract(cylinder(root,T.filmRadiusMm,T.filmThicknessMm,T.tubeOrigin,violet),
  {kind:'film-meniscus',center:T.tubeOrigin,radius:T.filmRadiusMm,height:T.filmThicknessMm});
 film.material.emissive=new THREE.Color('#3c073a');film.material.emissiveIntensity=.7;
 groups.push({id:'meniscus',object:film,center:T.tubeOrigin,kind:'linear',travel:[0,H]});

 housing(T.console);housing(T.meter);
 const buttons={pump:button('pump','PUMP',green,T.console.top),
  zero:button('zero','ZERO',amber,T.console.top),
  film:button('film','FILM',violet,T.meter.top),meterClock:button('meterClock','CLOCK',green,T.meter.top)};
 if(state.coupled)buttons.humidityRef=button('humidityRef','REF',m.black,T.meter.top);
 if(state.coupled) {
  const q=T.controls.source,k=h.dialKnob(root,q,22);
  contract(k.children[0],{kind:'knob',center:q,radius:22,height:7});
  groups.push({id:'source',object:k,center:q,kind:'rotary',travel:[0,1]});s.register('source',k,['press','turn']);
  buttons.source=k;label('SOURCE',[83,8],[q[0],q[1]-20,T.console.top+1.3]);
 } else if(state.nonideal)buttons.source=button('source','SOURCE',m.black,T.console.top);
 const lcd=face(T.screen.size,T.screen.center,()=>{});
 function pressureLCD(ctx,r) {
  const w=ctx.canvas.width,ht=ctx.canvas.height;
  ctx.save();ctx.scale(w/1440,ht/448);ctx.fillStyle='#102d34';ctx.fillRect(0,0,1440,448);
  ctx.textBaseline='middle';ctx.textAlign='left';ctx.fillStyle='#9bc9cb';ctx.font='25px sans-serif';
  ctx.fillText('CDG',25,30);
  ctx.fillStyle='#e2f8d6';ctx.font='bold 100px monospace';ctx.fillText(r.pressureText,27,118,574);
  ctx.font='32px sans-serif';ctx.fillText('Pa',610,131);
  ctx.fillStyle='#c9e9e2';ctx.font='45px monospace';ctx.fillText('t '+r.timeText+' s',28,214,646);
  ctx.font='28px monospace';ctx.fillText('PUMP '+(r.pump?'ON':'OFF')+'  V1 '+r.valvePct.toFixed(1)+'%',28,292);
  ctx.fillText('V2 '+r.inletPct.toFixed(1)+'%',28,339);
  if(r.nonideal) {
   ctx.fillStyle='#e2f8d6';ctx.font='32px monospace';
   ctx.fillText('HEAD '+r.headTemperatureK.toFixed(2)+' K',760,120);
   ctx.fillText('SOURCE',760,200);
   ctx.font='34px monospace';ctx.fillText(['CHAMBER','REF 0.020 Pa','REF 10.020 Pa','REF 40.020 Pa','REF 80.020 Pa'][r.gaugeSource],760,253);
  }
  ctx.restore();
 }
 if(lcd)displays.push({tex:lcd,draw:pressureLCD,last:''});
 const timer=face(T.meterScreen.size,T.meterScreen.center,()=>{});
 function flowLCD(ctx,r) {
  const w=ctx.canvas.width,ht=ctx.canvas.height;
  ctx.save();ctx.scale(w/1000,ht/535);ctx.fillStyle='#112f30';ctx.fillRect(0,0,1000,535);
  ctx.textBaseline='middle';ctx.textAlign='left';ctx.fillStyle='#9bced0';ctx.font='29px sans-serif';ctx.fillText('mL / s',28,36);
  ctx.fillStyle='#e5f3d9';ctx.font='34px monospace';
  if(r.coupled)ctx.fillText('Pr '+(r.referenceCellPa/1000).toFixed(3)+' kPa  '+['SHUT','FILL','TRAP'][r.humidityRef],28,100);
  ctx.font='30px monospace';ctx.fillText('Pb = '+(r.meterPressurePa/1000).toFixed(3)+' kPa',28,157);
  ctx.fillText(r.coupled?`Tm ${r.meterTemperatureK.toFixed(2)} K`:
   r.nonideal?`Tc ${r.temperatureK.toFixed(2)} / Tm ${r.meterTemperatureK.toFixed(2)} K`:'T = '+r.temperatureK.toFixed(2)+' K (gas)',28,207);
  ctx.fillStyle='#efecbf';ctx.font='bold 94px monospace';ctx.fillText(r.meterClockText,30,300,691);
  ctx.font='34px sans-serif';ctx.fillText('Δt / s',779,316);
  ctx.fillStyle='#9bced0';ctx.font='33px monospace';ctx.fillText(r.meterClockRunning?'CLOCK RUNNING':'CLOCK STOPPED',28,391);
  ctx.fillStyle=r.launchReady?'#b5e2a0':'#f1ba68';ctx.font='29px sans-serif';ctx.fillText(r.launchReady?'FILM OFF':'FILM ON',28,443,940);
  ctx.restore();
 }
 if(timer)displays.push({tex:timer,draw:flowLCD,last:''});
 if(state.coupled) {
  housing(T.witness);
  const raw=face(T.witnessScreen.size,T.witnessScreen.center,()=>{});
  if(raw)displays.push({tex:raw,last:'',draw:(ctx,r)=>{
   const w=ctx.canvas.width,ht=ctx.canvas.height;
   ctx.save();ctx.scale(w/1000,ht/714);ctx.fillStyle='#112f30';ctx.fillRect(0,0,1000,714);
   ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillStyle='#9bced0';ctx.font='29px sans-serif';
   ctx.fillText('Ps',25,34);
   ctx.fillStyle='#e5f3d9';ctx.font='bold 68px monospace';ctx.fillText(r.sidePressurePa.toFixed(3)+' Pa',25,119);
   ctx.font='40px monospace';ctx.fillText('FW '+r.quartzWallHz.toFixed(2)+' Hz',25,235);
   ctx.fillText('FR '+r.quartzReferenceHz.toFixed(2)+' Hz',25,322);
   ctx.fillText('Tc '+r.temperatureK.toFixed(2)+' K',25,427);
   ctx.fillText('Ts '+r.sideTemperatureK.toFixed(2)+' K',25,514);
   ctx.restore();
  }});
 }
 // Certify the full continuous membrane travel from its launch datum before
 // any animation. Buttons/shafts use the same full-stroke mesh audit as legacy.
 const certificate=measureMechanicalSweeps(root,groups,contracts);
 let recordedPenetration=certificate.max_recorded_penetration;
 function update() {
  const r=read();h.spin(gate,-2*Math.PI*state.winding.valve);h.spin(inlet,-2*Math.PI*state.winding.inlet);
  if(state.coupled)h.spin(buttons.source,-2*Math.PI*state.winding.source);
  buttons.pump.material=r.pump?green:red;
  film.position.z=fz+filmHeightMm(state.film.volumeMl);film.visible=state.film.active;
  buttons.meterClock.material=r.meterClockRunning?green:teal;
  for(const d of displays){const key=JSON.stringify(r);if(key!==d.last){d.draw(d.tex.canvas.getContext('2d'),r);d.tex.texture.needsUpdate=true;d.last=key;}}
 }
 function audit() {
  const motion=state.mechanicalMotion,ranges={};
  for(const g of groups) {
   if(g.id==='meniscus'){ranges[g.id]=[0,filmHeightMm(state.film.maximumVolumeMl)];continue;}
   const values=g.kind==='rotary'?[motion.initialTurns[g.id]]:[0];
   for(const e of motion.events.filter(e=>e.id===g.id))values.push(...(e.kind==='turn'?[e.fromTurns,e.toTurns]:e.pathMm));
   ranges[g.id]=[Math.min(...values),Math.max(...values)];
  }
  const within=groups.every(g=>ranges[g.id][0]>=g.travel[0] && ranges[g.id][1]<=g.travel[1]);
  recordedPenetration=Math.max(recordedPenetration,certificate.max_recorded_penetration);
  return {...certificate,design:T.design,units:'mm, L, mL, Pa, s, L/s',
   max_recorded_penetration:recordedPenetration,actual_motion_ranges:ranges,
   actual_motion_events:motion.events.length,actual_paths_within_certificate:within,
   film_motion_segments:state.film.motion.length,film_position_mm:filmHeightMm(state.film.volumeMl),
   volume_mark_positions_mm:[T.gateAMm,T.gateBMm],volume_mark_span_ml:T.areaMm2*(T.gateBMm-T.gateAMm)/1000,
   volumeL:volumeL(),pressureRangePa:[0,100],gaugeTauS:T.gaugeTauS,
   release_gate_pass:certificate.release_gate_pass&&within};
 }
 // Author-only analog observer: locate violet film pixels in the real canvas,
 // then interpolate the physical ruler. Build-only tests use a pixel-quantized
 // projection oracle; the actual golden never uses film.position as a reading.
 function scaleReading(view) {
  if(!film.visible)return null;
  const [width,height]=renderSize;
  const pixel=v=>project(view,[fx,fy,fz+filmHeightMm(v)]).y*height;
  let observedY;
  if(canvas) {
   const a=project(view,[fx-T.filmRadiusMm,fy,fz]),b=project(view,[fx+T.filmRadiusMm,fy,fz+H]);
   const x0=Math.max(0,Math.floor(Math.min(a.x,b.x)*width)-2),x1=Math.min(width,Math.ceil(Math.max(a.x,b.x)*width)+2);
   const y0=Math.max(0,Math.floor(Math.min(pixel(0),pixel(5)))-2),y1=Math.min(height,Math.ceil(Math.max(pixel(0),pixel(5)))+2);
   if(x1<=x0||y1<=y0)return null;
   const copy=document.createElement('canvas');copy.width=x1-x0;copy.height=y1-y0;
   const ctx=copy.getContext('2d',{willReadFrequently:true});
   ctx.drawImage(canvas,x0,y0,copy.width,copy.height,0,0,copy.width,copy.height);
   const rgba=ctx.getImageData(0,0,copy.width,copy.height).data,rows=[];
   for(let y=0;y<copy.height;y++) {
    let n=0;for(let x=0;x<copy.width;x++){const k=4*(y*copy.width+x),r=rgba[k],g=rgba[k+1],bl=rgba[k+2];if(r>45&&bl>45&&r>1.35*g&&bl>1.3*g)n++;}
    if(n>=3)rows.push({y:y+y0,n});
   }
   if(!rows.length)return null;
   observedY=rows.reduce((v,r)=>v+r.y*r.n,0)/rows.reduce((v,r)=>v+r.n,0);
  } else observedY=Math.round(project(view,[fx,fy,film.position.z]).y*height);
  const descending=pixel(0)>pixel(5);let lo=0,hi=5;
  for(let i=0;i<20;i++){const mid=(lo+hi)/2;if((pixel(mid)>observedY)===descending)lo=mid;else hi=mid;}
  const volumeMl=Math.round((lo+hi)/2*100)/100;
  return {volumeMl,pixelY:observedY,pixelError:Math.abs(pixel(volumeMl)-observedY),channel:canvas?'canvas-pixels':'build-only-oracle'};
 }
 return {render(view){update();s.render(view);},scaleReading,hit:s.hit,focus:s.focus,controlPoint:s.controlPoint,destroy:s.destroy,audit,physicsReport:audit};
}
