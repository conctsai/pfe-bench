import {createStage,THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,FIXTURES} from './geometry.js';
import {detectorReading} from './detector.js';
export const FRONT={horizontal:0,vertical:58,zoom:1.07,target:[-40,35,45]};
export function makePotentiometerRenderer(canvas,s){
 const stage=createStage(canvas),{root,materials:m,box,cylinder,ring,mesh,panel,texture,register,bolt}=stage,h=hardware(stage);
 m.wood=new THREE.MeshStandardMaterial({color:'#6b4b34',roughness:.65,metalness:.03});m.green=new THREE.MeshStandardMaterial({color:'#29433f',roughness:.55,metalness:.12});m.brass=new THREE.MeshStandardMaterial({color:'#c1a25b',roughness:.34,metalness:.75});const red=new THREE.MeshStandardMaterial({color:'#a83e32',roughness:.6});
 for(const f of FIXTURES){if(f.id==='board')h.housing(root,f.size,f.position,m.wood,7);else box(root,f.size,f.position,m[f.material]);}
 for(const x of [-540,140])for(const y of [-165,175])bolt(root,[x,y,26.6],2.4);
 // Physical wire spans and negligible-resistance copper return conductors.
 const ys=[G.fineY,...Array.from({length:10},(_,i)=>-60+i*20)];
 for(const [i,y]of ys.entries()){
  cylinder(root,G.wireRadius,G.span,[G.startX+G.span/2,y,G.wireZ],m.brass,'x');
  for(const x of [G.startX,G.startX+G.span]){cylinder(root,2.5,1.5,[x,y,26.8],m.black);cylinder(root,1.3,.7,[x,y,27.7],m.brass);bolt(root,[x,y,28.5],.9);}
  if(i>0){const x=i%2===1?G.startX:G.startX+G.span,previous=ys[i-1];h.cable(root,[[x,previous,28],[x+(x< -100?-7:7),(previous+y)/2,28],[x,y,28]],m.brass,.7);}
 }
 for(const y of [-135,-105])cylinder(root,2,524,[-270,y,36],m.steel,'x');
 cylinder(root,1.5,550,[-265,-146,36],m.steel,'x');
 const screw=new THREE.Group();screw.position.set(14,-146,36);root.add(screw);cylinder(screw,7,10,[0,0,0],m.black,'x');for(let i=0;i<32;i++){const a=i*Math.PI/16;box(screw,[9,.5,.5],[0,6.65*Math.cos(a),6.65*Math.sin(a)],m.metal);}register('fine-screw',screw,['turn']);
 const ruler=texture(2048,256,c=>{c.fillStyle='#eee9cf';c.fillRect(0,0,2048,256);c.strokeStyle='#23323a';c.fillStyle='#23323a';c.textAlign='center';c.textBaseline='middle';c.font='30px sans-serif';for(let mm=0;mm<=500;mm++){const x=mm/500*2048;c.lineWidth=mm%10===0?2.2:1;c.beginPath();c.moveTo(x,0);c.lineTo(x,mm%10===0?85:mm%5===0?61:40);c.stroke();if(mm%10===0)c.fillText(mm/10,Math.max(16,Math.min(2032,x)),158);}});
 panel(root,[500,30],[-270,-165,26.15],ruler);h.print(root,'cm',[15,8],[-543,-165,26.2],'#d9dfd9');
 const fine=new THREE.Group();root.add(fine);register('fine',fine,['pick']);
 for(const y of [-15,15])ring(fine,2.2,4,12,[0,y,36],m.steel,'x');
 for(const x of [-8,8])box(fine,[8,46,6],[x,0,43],m.black);
 for(const y of [-21,21])box(fine,[24,4,6],[0,y,43],m.black);
 ring(fine,1.7,4,10,[0,-26,36],m.brass,'x');box(fine,[8,9,4],[0,-21,38],m.black);
 box(fine,[1.2,17,.5],[0,-30,29.3],red);box(fine,[2,3,12],[0,-23,35],m.black);
 const key=new THREE.Group();fine.add(key);cylinder(key,5.5,6,[0,0,51],m.black);cylinder(key,.8,22,[0,0,40.15],m.brass);mesh(key,new THREE.SphereGeometry(1,32,20),m.brass,[0,0,30.15]);register('key',key,['press']);
 const springGeometry=new THREE.BufferGeometry(),springMaterial=new THREE.LineBasicMaterial({color:'#aab5b8'}),spring=new THREE.Line(springGeometry,springMaterial);spring.userData.ignoreRay=true;fine.add(spring);
 // Captive coarse plug traverses an actual row of separated conductive pads.
 for(const x of [78,110])cylinder(root,2,220,[x,20,38],m.steel,'y');
 for(let n=0;n<=10;n++){const y=G.tapY+n*G.tapPitch;box(root,[12,6,1],[G.tapX,y,28.5],m.brass);h.print(root,(n*.5).toFixed(1),[18,9],[56,y,26.2],'#e6eadb');
  // Each tap goes through an insulated feed-through to the corresponding
  // serpentine junction; this rear wiring lies inside the wooden enclosure.
  const x=n%2===0?G.startX:G.startX+G.span,wireY=ys[n];h.cable(root,[[x,wireY,28],[x,wireY,15],[88,y,15],[88,y,28]],m.brass,.45);
 }
 h.print(root,'m',[12,8],[56,147,26.2],'#e6eadb');
 const tap=new THREE.Group();root.add(tap);register('tap',tap,['pick']);
 for(const x of [-16,16]){const bearing=new THREE.Group();bearing.position.set(x,0,38);bearing.rotation.x=Math.PI/2;tap.add(bearing);ring(bearing,2.2,4,10,[0,0,0],m.steel,'z');}
 box(tap,[48,20,7],[0,0,45.5],m.black);cylinder(tap,6,10,[0,0,54],m.black);cylinder(tap,1,14,[-6,0,37],m.brass);box(tap,[4,4,1],[-6,0,29.5],m.brass);box(tap,[13,.8,.5],[-29,0,30],red);box(tap,[2,4,13],[-23,0,37],m.black);
 h.housing(root,[230,205,70],G.meter,m.green,8);box(root,[212,187,2],[330,35,63],m.metal);
 const dial=texture(768,512,c=>{c.fillStyle='#ede8d5';c.fillRect(0,0,768,512);c.translate(384,435);c.strokeStyle='#23312e';c.fillStyle='#23312e';c.lineWidth=2;c.textAlign='center';c.textBaseline='middle';for(let i=-50;i<=50;i++){const v=i/5,a=(90-v*4.5)*Math.PI/180,r=i%10===0?300:i%5===0?310:318;c.beginPath();c.moveTo(r*Math.cos(a),-r*Math.sin(a));c.lineTo(328*Math.cos(a),-328*Math.sin(a));c.stroke();if(i%10===0){c.font='27px sans-serif';c.fillText(v,363*Math.cos(a),-363*Math.sin(a));}}c.font='34px sans-serif';c.fillText('µA',0,-115);});
 box(root,[192,136,4],[330,58,66],m.black);const analog=panel(root,[184,128],[330,58,68.2],dial);if(analog)analog.visible=s.instrument.detector==='analog';
 const needle=new THREE.Group();needle.position.set(330,13.3,69.2);root.add(needle);box(needle,[.8,79,1],[0,39.5,0],red);cylinder(needle,4,2,[0,0,0],m.black);needle.visible=s.instrument.detector==='analog';
 const digital=texture(768,512,()=>{}),screen=panel(root,[184,128],[330,58,68.2],digital);if(screen)screen.visible=s.instrument.detector==='digital';
 cylinder(root,3,5,[330,-33,66],m.steel);const zero=h.dialKnob(root,[330,-33,71],12);register('zero',zero,['turn']);
 h.housing(root,[260,116,52],G.controls,m.black,7);box(root,[244,100,2],[320,-190,45],m.metal);
 const switches={};for(const [id,x,label]of [['power',234,'⏻'],['protect',313,'100k / 0 Ω'],['cell',393,'E₀ / Eₓ']]){cylinder(root,3,6,[x,-185,46],m.steel);const t=h.toggle(root,[x,-185,49]);switches[id]=t;register(id,t.base,['press']);}
 h.housing(root,[184,118,52],[320,218,18],m.black,7);box(root,[168,102,2],[320,218,45],m.metal);
 cylinder(root,4,8,[320,212,47],m.steel);const rheostat=h.dialKnob(root,[320,212,52],26);register('rheostat',rheostat,['turn']);
 const scale=texture(512,512,c=>{c.clearRect(0,0,512,512);c.strokeStyle='#223139';c.fillStyle='#223139';c.textAlign='center';c.textBaseline='middle';c.font='29px sans-serif';for(let r=0;r<=360;r+=20){const a=(225-r/360*270)*Math.PI/180;c.beginPath();c.moveTo(180*Math.cos(a)+256,256-180*Math.sin(a));c.lineTo(198*Math.cos(a)+256,256-198*Math.sin(a));c.stroke();if(r%60===0)c.fillText(r,224*Math.cos(a)+256,256-224*Math.sin(a));}});const plate=panel(root,[100,100],[320,212,46.3],scale);if(plate){plate.material.transparent=true;plate.material.depthWrite=false;plate.userData.ignoreRay=true;}
 const cells=[[-430,256,'E₀','1.01860 V'],[-170,256,'Eₓ',''],[77,256,'DC','']];
 for(const [x,y,label,value]of cells){h.housing(root,[178,100,44],[x,y,14],m.black,6);box(root,[160,82,2],[x,y,37],m.metal);h.print(root,label,[25,17],[x,y-23,38.2]);if(value)h.print(root,value,[126,16],[x,y+3,38.2]);}
 const terminals={};for(const [id,x,y,z]of [['std+',-485,280,39],['std-',-375,280,39],['x+',-225,280,39],['x-',-115,280,39],['v+',22,280,39],['v-',132,280,39],['r+',252,250,47],['r-',388,250,47],['g+',245,115,65],['g-',415,115,65],['k0',207,-165,47],['k1',433,-165,47],['a',-545,145,27],['b',20,-120,27],['c',132,-92,27],['f',-545,-90,27]])terminals[id]=h.terminal(root,[x,y,z],id.endsWith('+')?red:m.black);
 function lead(a,b,via,color=m.rubber){h.cable(root,[terminals[a],...via,terminals[b]],color,1.7);}
 lead('v+','r+',[[22,326,35],[190,326,5],[236,283,29]],red);lead('v-','b',[[155,322,35],[164,183,25],[166,-122,28]],m.rubber);
 lead('r-','a',[[440,286,35],[473,343,10],[-560,348,15],[-576,180,25]],red);lead('std+','k0',[[-495,326,40],[-575,320,-6],[-600,-252,-6],[207,-250,22]],red);
 lead('std-','k1',[[-365,318,42],[469,326,-6],[486,-246,0],[433,-244,23]]);lead('x+','k0',[[-240,327,44],[-578,337,-4],[-613,-268,-4],[192,-264,20]],red);
 lead('x-','k1',[[-105,313,44],[453,313,-4],[466,-233,0],[428,-231,25]]);lead('k1','g-',[[469,-125,27],[476,147,31]]);lead('g+','f',[[216,153,75],[-575,195,75],[-568,-90,40]],red);lead('k0','c',[[190,-150,48],[160,-115,42]],red);
 h.cable(root,[[G.startX,120,28],[-536,138,29],terminals.a],m.brass,.7);h.cable(root,[[-20,-120,28],terminals.b],m.brass,.7);
 const flexMaterial=new THREE.MeshStandardMaterial({color:'#a83e32',roughness:.8}),fineFlex=new THREE.Mesh(new THREE.BufferGeometry(),flexMaterial),tapFlex=new THREE.Mesh(new THREE.BufferGeometry(),flexMaterial);root.add(fineFlex,tapFlex);let lastFine=null,lastTap=null;
 function flex(mesh,points){mesh.geometry.dispose();mesh.geometry=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),64,1.1,8,false);}
 function update(){
  fine.position.set(G.startX+s.fine,G.fineY,0);key.position.z=s.key?-1:1;tap.position.set(94,s.tapY,0);screw.rotation.x=-s.fine/2*Math.PI*2;
  if(lastFine!==s.fine){lastFine=s.fine;const x=G.startX+s.fine;flex(fineFlex,[terminals.f,[-548,-87,75],[x,-87,75],[x+8,-141,48]]);}if(lastTap!==s.tapY){lastTap=s.tapY;flex(tapFlex,[terminals.c,[148,-92,75],[144,s.tapY,75],[94,s.tapY,60]]);}
  const points=Array.from({length:121},(_,i)=>{const t=i/120,a=t*Math.PI*12;return new THREE.Vector3(2.8*Math.cos(a),2.8*Math.sin(a),44+t*(s.key?3:5));});springGeometry.setFromPoints(points);
  h.spin(zero,-s.zeroAdjust*2*Math.PI);h.spin(rheostat,(225-s.rheostat/360*270)*Math.PI/180);
  for(const [id,t]of Object.entries(switches)){const on=id==='protect'?s.protected:id==='cell'?s.cell==='unknown':s.power;t.lever.rotation.x=(on?1:-1)*.38;}
  const reading=detectorReading(s);if(reading.needle!==null)needle.rotation.z=-reading.needle*Math.PI/40;
  if(digital){const c=digital.canvas.getContext('2d');c.fillStyle='#182a21';c.fillRect(0,0,768,512);c.fillStyle='#c0d9af';c.textAlign='center';c.textBaseline='middle';c.font='100px monospace';c.fillText(reading.text??'',384,220);c.font='45px sans-serif';c.fillText(reading.unit,384,345);digital.texture.needsUpdate=true;}
 }
 return {...stage,render(view){update();stage.render(view);}};
}
