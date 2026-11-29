// Native dimensions: mm. X is transverse, Y along the rail, Z is up.
const freeze = o => { if(o && typeof o==='object') { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };
export const G = freeze({
 probe: {min:-12, max:12, pitch:.5, resolution:.01, aperture:.04, apertureHeight:.20},
 slit: {min:-3, max:3, pitch:.25, resolution:.01, width:.025, height:.12, mountYawDeg:30},
 yaw: {min:-15, max:15, pitch:2, resolution:.1},
 distance: {pitch:10, resolution:.1},
 screen: {width:48, height:28, pixels:1200, rows:700},
 tolerance: {absoluteMM:.008, relative:.025},
 layouts: {
  bench: {
   wavelengthNm:632.8, axisX:540, slitY:235, beamZ:180,
   distanceMin:500, distanceMax:850, distanceDefault:650,
   baseSize:[600,1240,32], baseCenter:[600,-70,-16],
   railLength:1170, railCenterY:-65, railZ:24,
   laserY:402, laserLength:165, laserRadius:26,
   console:[780,-430,74], accent:'#386480',
  },
  module: {
   wavelengthNm:532.0, axisX:585, slitY:145, beamZ:215,
   distanceMin:300, distanceMax:600, distanceDefault:420,
   baseSize:[430,850,56], baseCenter:[600,-95,28],
   // Rail ends -493..307 leave room for the full 600 mm screen travel.
   // Both source mounting feet remain on the rail, behind the slit stage.
   railLength:800, railCenterY:-93, railZ:68,
   laserY:245, laserLength:118, laserRadius:19,
   console:[730,-336,115], accent:'#276f68',
  },
 },
});
export const layout = s => G.layouts[s.variant];
export const screenY = s => layout(s).slitY - s.distanceMM;
export const FRONT = freeze({horizontal:50,vertical:40,zoom:.70,target:[600,-110,15]});
// Focus on the solid right upright, not through the open aperture.
export const slitView = s => ({horizontal:12,vertical:15,zoom:5.2,
 target:[layout(s).axisX+48,layout(s).slitY+3,layout(s).beamZ-4]});
export const screenView = s => ({horizontal:0,vertical:5,zoom:4.65,
 target:[layout(s).axisX,screenY(s),layout(s).beamZ-32]});
export const fringeView = s => ({horizontal:0,vertical:0,zoom:17.5,
 target:[layout(s).axisX,screenY(s),layout(s).beamZ-1]});
export const sourceView = s => ({horizontal:22,vertical:36,zoom:3.7,
 target:[layout(s).axisX,layout(s).laserY-35,layout(s).beamZ]});
export const consoleView = s => ({horizontal:0,vertical:18,zoom:4.7,
 target:[layout(s).console[0],layout(s).console[1]-30,layout(s).console[2]+15]});

// Mechanical dimensions shared with the renderer. Face coordinates are
// [transverse, vertical, toward observer]; audit coordinates are X,Y,Z.
export const M = freeze({
 rail:{width:24,height:20,steelWidth:12,steelHeight:3,steelZ:11.5,endOffset:12,stopSize:[124,18,27]},
 carriage:{size:[148,74,16],z:24,shoeRadius:8,shoeLength:3,shoeZ:-9.5,shoeXY:[38,24]},
 console:{bench:[168,130,80],module:[96,112,60]},
 slitFrame:[
  {id:'slit.left',size:[12,87,18],at:[-48,-4,-12]},
  {id:'slit.right',size:[12,87,18],at:[48,-4,-12]},
  {id:'slit.bottom',size:[126,10,18],at:[0,-50,-12]},
  {id:'slit.top',size:[126,10,18],at:[0,40,-12]},
 ],
 slitPieces:[
  // The deep saddle still slides parallel to X on the original guide rods.
  // Its keyed forks and foil rotate rigidly about the aperture-centre axis.
  {id:'slit.slide',size:[58,12,32],at:[0,-31,-4],material:'metal'},
  {id:'slit.forkL',size:[6,26,6],at:[-21,-15,-3],oblique:true},
  {id:'slit.forkR',size:[6,26,6],at:[21,-15,-3],oblique:true},
 ],
 slitRing:{id:'slit.ring',size:[54,54,6],at:[0,0,-4],inner:12},
 // 3 mm rods pass through the slide bearing, below the fork/rim bottoms.
 slitGuides:{radius:1.5,length:112,v:[-30,-34.5]},
 // Forward LCD clears the deeper saddle by 3 mm; a separate engraved line
 // gives the fixed holder azimuth, not a worked spacing correction.
 slitLCD:{id:'slit.lcd',size:[105,45,3],at:[-8,-57.5,16.5],display:[-8,-46,18.1],zero:[0,-62,18.1],angle:[-8,-74,18.1]},
 headPanels:[
  {id:'head.top',size:[168,24,22],at:[0,36,-11]},
  {id:'head.left',size:[57,48,22],at:[-55.5,0,-11]},
  {id:'head.right',size:[57,48,22],at:[55.5,0,-11]},
  {id:'head.bottom',size:[168,10,22],at:[0,-29,-11]},
  {id:'head.rubberTop',size:[54,10,4],at:[0,19,-2],material:'rubber'},
  {id:'head.rubberBottom',size:[54,10,4],at:[0,-19,-2],material:'rubber'},
  {id:'head.rubberL',size:[3,28,4],at:[-25.5,0,-2],material:'rubber'},
  {id:'head.rubberR',size:[3,28,4],at:[25.5,0,-2],material:'rubber'},
 ],
 headCase:{id:'head.case',size:[168,78,22],at:[0,-73,-11]},
 // A contact field stop samples the frosted screen at u=X, v=0, n=0.
 // Its four solid lips leave a native 0.04 x 0.20 mm opening. The sensor
 // faces the screen behind that stop; the gold lower hairline is a cursor,
 // not a 28 mm tall photosensitive wire. All pieces move with the same X.
 probePieces:[
  {id:'probe.bearing',size:[2.4,5,2.5],at:[0,20,2]},
  // Stem runs 0.275 mm in front of the guide's circumscribed surface.
  {id:'probe.stem',size:[.25,19.6,.35],at:[0,10.2,2.8]},
  {id:'probe.elbow',size:[.8,.20,3.0],at:[0,.4,1.5]},
  {id:'probe.stopL',size:[(.8-G.probe.aperture)/2,.8,.30],at:[-(.8+G.probe.aperture)/4,0,.15]},
  {id:'probe.stopR',size:[(.8-G.probe.aperture)/2,.8,.30],at:[(.8+G.probe.aperture)/4,0,.15]},
  {id:'probe.stopT',size:[G.probe.aperture,(.8-G.probe.apertureHeight)/2,.30],at:[0,(.8+G.probe.apertureHeight)/4,.15]},
  {id:'probe.stopB',size:[G.probe.aperture,(.8-G.probe.apertureHeight)/2,.30],at:[0,-(.8+G.probe.apertureHeight)/4,.15]},
  {id:'probe.sensor',size:[G.probe.aperture,G.probe.apertureHeight,.05],at:[0,0,.325],material:'ink'},
  {id:'probe.cursor',size:[.04,13.6,.05],at:[0,-7.2,.325]},
  {id:'probe.pointer',size:[.8,2.5,.2],at:[0,-15,.325]},
 ],
});

export function mechanicalBodies(variant) {
 const l=G.layouts[variant],out=[];
 const origins={fixed:[0,0,0],slit:[l.axisX,l.slitY,l.beamZ],
  carriage:[l.axisX,l.slitY,l.railZ+M.carriage.z],head:[l.axisX,l.slitY,l.beamZ],probe:[l.axisX,l.slitY,l.beamZ]};
 const add=(id,motion,size,at,mates=[])=>out.push({id,motion,size:[...size],at:[...at],base:[...origins[motion]],mates});
 const face=(id,motion,size,p,mates=[],fixedYawDeg=0)=>{
  const at=[p[0],-p[2],p[1]],sz=[size[0],size[2],size[1]];
  if(motion==='fixed')for(let i=0;i<3;i++)at[i]+=[l.axisX,l.slitY,l.beamZ][i];
  add(id,motion,sz,at,mates);
  out.at(-1).fixedYawDeg=fixedYawDeg;
 };
 const knobBound=(id,motion,p,r)=>{
  // Circumscribes every rotation of the shared hardware.knob ridges/pointer.
  const radius=Math.hypot(r+.55,.6);
  face(id,motion,[2*radius,2*radius,8.2],[p[0],p[1],p[2]+.6]);
 };
 const baseTop=l.baseCenter[2]+l.baseSize[2]/2;
 add('base','fixed',[l.baseSize[0]+2,l.baseSize[1]+2,l.baseSize[2]],l.baseCenter);
 for(const x of [-38,38]) {
  add('rail.'+x,'fixed',[M.rail.width,l.railLength,M.rail.height],[l.axisX+x,l.railCenterY,l.railZ]);
  add('steel.'+x,'fixed',[M.rail.steelWidth,l.railLength,M.rail.steelHeight],[l.axisX+x,l.railCenterY,l.railZ+M.rail.steelZ]);
 }
 for(const side of [-1,1]) {
  const y=l.railCenterY+side*(l.railLength/2+M.rail.endOffset);
  add('stop.'+side,'fixed',M.rail.stopSize,[l.axisX,y,l.railZ+3]);
  for(const x of [-38,38])add('stopFoot.'+side+'.'+x,'fixed',[16,16,l.railZ-10.5-baseTop],
   [l.axisX+x,y,(l.railZ-10.5+baseTop)/2]);
 }
 for(const y of [l.railCenterY-l.railLength/2+30,l.railCenterY,l.railCenterY+l.railLength/2-30])
  add('railSupport.'+y,'fixed',[92,18,l.railZ-10-baseTop],[l.axisX,y,(l.railZ-10+baseTop)/2]);
 if(variant==='module')for(const x of [411,789])add('guard.'+x,'fixed',[16,792,45],[x,-95,76]);
 // A circumscribed source envelope includes the mounting plate, head and
// fins. It is conservative; no measured slit parameter enters any bounds.
 const sourceTop=l.beamZ+(variant==='module'?35.6:l.laserRadius+1.6);
 // The output ring projects 1 mm beyond the front of the mounting plate.
 add('source','fixed',[112,l.laserLength+9,sourceTop-(l.railZ+13)],
  [l.axisX,l.laserY-.5,(sourceTop+l.railZ+13)/2]);
 add('slit.base','fixed',[126,68,12],[l.axisX,l.slitY,l.railZ+23]);
 const postLo=l.railZ+29,postHi=l.beamZ-58;
 for(const x of [-31,31])add('slit.post.'+x,'fixed',[14,14,postHi-postLo],[l.axisX+x,l.slitY,(postHi+postLo)/2]);
 for(const p of M.slitFrame)face(p.id,'fixed',p.size,p.at);
 const guides=['slit.guide0','slit.guide1'];
 M.slitGuides.v.forEach((v,i)=>face(guides[i],'fixed',[M.slitGuides.length,2*M.slitGuides.radius,2*M.slitGuides.radius],[0,v,0],['slit.slide']));
 const holderYaw=-G.slit.mountYawDeg;
 for(const p of M.slitPieces)face(p.id,'slit',p.size,p.at,[],p.oblique?holderYaw:0);
 face(M.slitRing.id,'slit',M.slitRing.size,M.slitRing.at,[],holderYaw);
 face('slit.foil','slit',[26,26,.1],[0,0,-.05],[],holderYaw);
 for(const x of [-23,23])face('slit.bolt.'+x,'slit',[4.6,4.6,1.2],[x,0,.15],[],holderYaw);
 face(M.slitLCD.id,'fixed',M.slitLCD.size,M.slitLCD.at);
 face('slit.pitchPlate','fixed',[48,12,2],[67,-44,6]);
 knobBound('slit.knob','fixed',[66,-23,7],13);
 add('carriage.body','carriage',M.carriage.size,[0,0,0]);
 for(const x of [-38,38])for(const y of [-24,24])add('carriage.shoe.'+x+'.'+y,'carriage',
  [2*M.carriage.shoeRadius,2*M.carriage.shoeRadius,M.carriage.shoeLength],[x,y,M.carriage.shoeZ]);
 const neckHeight=l.beamZ-92-(l.railZ+32);
 add('carriage.neck','carriage',[24,24,neckHeight],[0,15,8+neckHeight/2],['head.case']);
 const driveR=Math.hypot(15.55,.6);
 add('carriage.knob','carriage',[2*driveR,8.2,2*driveR],[0,-44-.6,12]);
 for(const p of M.headPanels)face(p.id,'head',p.size,p.at);
 const hc=M.headCase;
 // Shared hardware.housing has a 1 mm bevel. Include the front LCD/backer
 // and screw heads (up to n=1.8), plus the rear rubber feet below.
 face(hc.id,'head',[hc.size[0]+2,hc.size[1]+2,hc.size[2]+1.8],
  [hc.at[0],hc.at[1],hc.at[2]+.9],['carriage.neck']);
 for(const x of [-72,72])for(const v of [-100,-46])face('head.foot.'+x+'.'+v,'head',[14,14,6],[x,v,-25]);
 face('head.glass','head',[G.screen.width,G.screen.height,0],[0,0,0]);
 for(const v of [18,22])face('head.guide.'+v,'head',[40,1.3,1.3],[0,v,1.7],['probe.bearing']);
 for(const x of [-58,58])knobBound('head.knob.'+x,'head',[x,-9,7],13);
 // Bolt protrusions are separate from the open-window frame, not a filled
// box across the aperture. Thin printed labels have no collision volume.
 for(const x of [-77,77])for(const v of [-25,39])face('head.bolt.'+x+'.'+v,'head',[5,5,1.2],[x,v,1.05]);
 for(const p of M.probePieces)face(p.id,'probe',p.size,p.at);
 const [cw,ch,depth]=M.console[variant],czlo=Math.min(baseTop,l.console[2]-ch/2-1),czhi=l.console[2]+ch/2+1;
 add('console','fixed',[cw+2,depth+13.5,czhi-czlo],
  [l.console[0],l.console[1]+(depth+6-7.5)/2,(czlo+czhi)/2]);
 return out;
}
