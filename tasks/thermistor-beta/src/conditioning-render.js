import {THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G} from './geometry.js';
import {addThermowell} from './thermowell-render.js';

export function rtdCertificateView() {
 return {horizontal:0,vertical:10,zoom:3.5,target:[330,-147,46]};
}
export function terminationView() {
 return {horizontal:0,vertical:78,zoom:3.1,target:[820,-258,38]};
}
export function addConditioner(stage,state,colors,dynamicFace) {
 const {root,materials:m,box,cylinder,texture,panel,register}=stage;
 const {cream,red,green}=colors,h=hardware(stage),amber=stage.mat('#c2822f',.2,.55);

 box(root,[390,118,2],[382,-236,2],cream);
 const wiring=texture(2048,620,c=>{
  c.scale(2048/1000,620/310);c.fillStyle='#f1ebd9';c.fillRect(0,0,1000,310);
  c.fillStyle='#263e49';c.strokeStyle='#263e49';c.lineWidth=2.5;c.strokeRect(8,8,984,294);
  const line=(...p)=>{c.beginPath();c.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);c.stroke();};
  const text=(s,x,y,size=23)=>{c.font=`${size}px sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillText(s,x,y);};
  const dot=(x,y)=>{c.beginPath();c.arc(x,y,4,0,2*Math.PI);c.fill();};
  text('2-WIRE PROBE · CuNi44 / 42 AWG',500,30,27);
  for(const y of [85,242]) {
   line(52,y,145,y);c.strokeRect(145,y-12,108,24);
   if(y===242)line(253,y,837,y);
   else {line(253,85,299,85);line(299,68,335,85,299,102,299,68);
    line(338,68,338,102);line(338,85,837,85);dot(277,85);dot(365,85);}
   for(const x of [52,440,642,837])dot(x,y);
  }
  text('ARM',62,164);text('lead',198,59);text('lead',198,274);
  text('D1',320,58,23);text('+',277,108,18);text('−',365,108,18);
  line(440,85,440,102);dot(440,102);dot(440,137);line(440,137,463,111);
  line(440,137,440,161);c.strokeRect(426,161,28,53);line(440,214,440,242);
  line(421,212,460,161);text('NTC',372,187);text('LINK',371,130);
  line(642,85,642,137);c.strokeRect(628,137,28,57);line(642,194,642,242);
  text('Rₚ',695,164,26);text('CONDITIONER',640,273,21);
  line(837,85,837,125);dot(837,125);dot(837,194);line(837,194,864,152);line(837,194,837,242);
  text('SHUNT',909,166,22);text('≤0.05 Ω',866,273,21);
 });
 panel(root,[390,118],[382,-236,3.1],wiring);

 const cert=texture(1536,420,c=>{
  const W=1536,H=420;c.fillStyle='#f1ebd9';c.fillRect(0,0,W,H);
  c.strokeStyle='#263e49';c.lineWidth=5;c.strokeRect(6,6,W-12,H-12);
  c.fillStyle='#263e49';c.textAlign='center';c.textBaseline='middle';
  const lines=['Pt100 · IEC 60751 · CAL ±0.03 °C','R₀ = 100.000 Ω',
   'A = +3.9083 × 10⁻³ °C⁻¹','B = −5.775 × 10⁻⁷ °C⁻²','0–80 °C · 4-WIRE · 0.10 / 2.00 mA'];
  for(let i=0;i<lines.length;i++){c.font=`${i===0?53:49}px sans-serif`;c.fillText(lines[i],W/2,47+i*81);}
 });
 panel(root,[256,70],[330,-146.8,45],cert,'y');

 // Same common-tip probe; the series junction and its sense taps are dry in the head.
 // Head shell with an actual guide opening for the moving insert.
 for(const [i,[size,pos]] of [
  [[68.3,100,36],[296.15,40,301]],[[63.7,100,36],[366.15,40,301]],
  [[4,48,36],[332.3,14,301]],[[4,48,36],[332.3,66,301]]].entries()) {
  const part=box(root,size,pos,cream);part.name='well-head-'+i;
  part.userData.wellSupport=true;part.userData.wellBoxObstacle=true;
 }
 for(const x of [269,391])for(const y of [-3,83])stage.bolt(root,[x,y,319.3],2);
 h.terminal(root,[306,66,320],red);h.terminal(root,[354,66,320],m.black);
 const sensePlus=h.terminal(root,[273,65,320],amber),senseMinus=h.terminal(root,[387,65,320],amber);
 h.print(root,'D1 +',[23,6],[273,78,319.3]);h.print(root,'D1 −',[23,6],[385,78,319.3]);
 h.print(root,'SHUNT',[45,8],[295,43,319.3]);h.print(root,'NTC LINK',[43,7],[368,48,319.3]);
 h.print(root,'SHUNT ≤0.05 Ω',[120,8],[330,-10.2,311],'#263e49','y');
 h.print(root,'D1 · Si JUNCTION',[126,8],[330,-10.2,300],'#263e49','y');
 dynamicFace([130,7],[330,-10.3,288],(c,W,H)=>{
  c.fillStyle='#e8e3d4';c.fillRect(0,0,W,H);c.fillStyle='#263e49';
  c.font=`${H*.8}px sans-serif`;c.textAlign='center';c.textBaseline='middle';
  c.fillText(`Pt100 I:${state.ptHigh?'2.00':'0.10'} mA   d:${state.ptDepthMM.toFixed(1)} mm`,W/2,H*.5);
 },'y');
 const caps=[];
 function pushButton(id,x,y,z,get) {
  const button=new THREE.Group();button.position.set(x,y,z);root.add(button);
  cylinder(button,13,3,[0,0,0],m.metal);
  const cap=cylinder(button,10,6,[0,0,6],m.black);register(id,button,['press']);
  caps.push({cap,x,y,z,get});
 }
 for(const [id,x,get,label] of [
  ['short',300,()=>state.shortClosed,()=>state.shortClosed?'SHORT':'OPEN'],
  ['link',360,()=>!state.ntcConnected,()=>state.ntcConnected?'LINK IN':'LINK OUT']
 ]) {
  pushButton(id,x,22,320,get);
  dynamicFace([45,9],[x===300?290:370,3,319.3],(c,W,H)=>{
   c.fillStyle='#f1ebd9';c.fillRect(0,0,W,H);c.fillStyle='#263e49';
   c.font=`${H*.8}px sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillText(label(),W/2,H*.52);
  });
 }
 pushButton('pt-current',330,6,320,()=>state.ptHigh);
 h.print(root,'Pt I',[18,5],[330,21,319.3]);
 const well=addThermowell(stage,state);
 cylinder(root,6,9,[330,78,323.5],m.metal);cylinder(root,7,9,[762,202,118.5],m.metal);
 h.cable(root,[[330,78,330],[326,128,365],[586,285,362],[732,264,257],
  [761,225,160],[762,202,124]],m.steel,2);
 h.print(root,'Pt100',[38,7],[798,202,114.3],'#eee8d6');

 // The selected input shunt is physically switched, not a channel-independent
 // correction. BR and D1 are two distinct terminal pairs; meter common goes to ADC.
 const plus=h.terminal(root,[835,202,114],green),minus=h.terminal(root,[867,202,114],m.black);
 h.print(root,'OUT',[41,7],[907,203,114.3],'#eee8d6');
 h.housing(root,[300,62,30],[820,-258,21],cream,5);
 const bp=h.terminal(root,[902,-237,37],green),bm=h.terminal(root,[902,-276,37],m.black);
 const dp=h.terminal(root,[952,-237,37],amber),dm=h.terminal(root,[952,-276,37],amber);
 h.print(root,'BR',[23,7],[902,-258,37.3]);h.print(root,'D1',[23,7],[952,-258,37.3]);
 h.cable(root,[plus,[912,238,165],[982,229,146],[992,-211,82],bp],green,1.4);
 h.cable(root,[minus,[937,248,169],[1000,234,148],[1007,-241,79],bm],m.rubber,1.4);
 h.cable(root,[sensePlus,[232,125,375],[505,300,380],[912,295,275],[1029,100,150],[1020,-206,83],dp],amber,1.2);
 h.cable(root,[senseMinus,[417,121,379],[611,327,388],[963,305,285],[1070,139,153],[1040,-226,80],dm],amber,1.2);
 cylinder(root,6,8,[687,-251,41],m.black);cylinder(root,5,5,[591.5,-170,65],m.black,'x');
 h.cable(root,[[687,-251,45],[642,-249,67],[585,-205,100],[582,-182,75],[589,-170,65]],m.rubber,2);
 pushButton('select',855,-258,37,()=>state.meterInput==='diode');
 h.print(root,'SELECT',[44,6],[855,-281,37.3]);
 dynamicFace([130,9],[766,-241,37.3],(c,W,H)=>{
  c.fillStyle='#f1ebd9';c.fillRect(0,0,W,H);c.fillStyle='#263e49';
  c.font=`${H*.8}px sans-serif`;c.textAlign='center';c.textBaseline='middle';
  c.fillText(state.meterInput==='diode'?'INPUT: D1':'INPUT: BRIDGE',W/2,H*.52);
 });
 h.print(root,`Rᴅ = ${(G.detectorLoadOhm/1000).toFixed(3)} kΩ`,[137,10],[766,-257,37.3]);
 h.print(root,'0.05% · SHUNT ACROSS INPUT',[139,6],[766,-275,37.3]);
 h.print(root,'Rᴅ + mV INPUT  →  SELECTED PAIR',[260,8],[820,-290.5,20],'#263e49','y');
 return {
  update() {
   let penetration=well.update();
   for(const {cap,x,y,z,get} of caps) {
    cap.position.z=get()?3:6;cap.material=get()?red:m.black;cap.updateWorldMatrix(true,true);
    const b=new THREE.Box3().setFromObject(cap);
    penetration=Math.max(penetration,z-1-b.min.z,b.max.z-(z+10),
     x-13-b.min.x,b.max.x-(x+13),y-13-b.min.y,b.max.y-(y+13),0);
   }
   return penetration;
  }
 };
}
