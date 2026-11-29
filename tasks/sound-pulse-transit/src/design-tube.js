import {THREE} from '../shared/stage.js';
import {G} from './design-geometry.js';

export function buildTube(st,h,s,colors) {
 const {root,box,cylinder,ring,texture,panel,materials:m}=st;
 const {mouthX:x,acousticY:y,acousticZ:z}=G,L=s.lengthMm,end=x+L;
 // A genuine hollow annular mesh, not a transparent solid cylinder.
 ring(root,G.tubeInner,G.tubeOuter,L-6,[x+6+(L-6)/2,y,z],colors.tube,'x');
 ring(root,G.tubeInner,27,6,[x+3,y,z],m.metal,'x');
 // Removable resistive woven mouth screen (a real open mesh, not a solid
 // transparent disk). Its acoustic sheet load is 0.25 of the duct impedance,
 // giving pressure reflection (Zload-Zduct)/(Zload+Zduct) = -0.60.
 ring(root,17.7,18,.3,[x,y,z],colors.brass,'x');
 for(let q=-17;q<=17;q+=1.5) {
  const outer=Math.sqrt(17.7**2-q*q),inner=Math.abs(q)<3.4?Math.sqrt(3.4**2-q*q):0;
  for(const sign of [-1,1]) {
   const len=outer-inner,center=sign*(outer+inner)/2;
   box(root,[.15,len,.10],[x,y+center,z+q],colors.brass);
   box(root,[.15,.10,len],[x,y+q,z+center],colors.brass);
  }
 }
 cylinder(root,27,8,[end+4,y,z],m.metal,'x'); // inner pressure face at x+L
 for(const px of [x+150,end-140]) {
  box(root,[92,88,12],[px,y,6],m.black);
  cylinder(root,8,66,[px,y,45],m.steel);
  ring(root,G.tubeOuter+.05,34,15,[px,y,z],m.black,'x');
  // The fixed saddle touches its support; the duct has a 0.05 mm slip fit.
  cylinder(root,8,10,[px,y,83],m.steel);
 }
 h.print(root,'CLOSED-END DUCT  /  ONE MOUTH MICROPHONE',[430,15],[x+L*.53,y,z+22.2],'#f1ead7');
 h.print(root,'RIGID CLOSED END',[136,12],[end-55,y+51,29],'#304b59');
 // Coaxial 6 mm probe: its pressure-sensitive face is exactly the mouth
 // datum x. The slender probe leaves the annular entrance open.
 cylinder(root,3,27.7,[x-14.15,y,z],m.black,'x');
 cylinder(root,3,.3,[x-.15,y,z],colors.mic,'x');
 box(root,[44,42,10],[x-28,y,5],m.black);
 cylinder(root,3,99,[x-21,y,59.5],m.steel);
 h.print(root,'MIC 1  /  x = 0',[145,12],[x-12,y+63,20]);
 h.cable(root,[[x-28,y,z],[x-67,y+18,94],[x-90,-50,28],[-255,17,26],[-164,25,122]],m.rubber,2.2);

 // Spring-release snapper with an actual 4 mm free stroke and unilateral
 // upper impact. The pressure event is generated at this contact in time.
 const sx=x-6,sy=y-30,base=91;
 box(root,[36,35,10],[sx,sy,5],m.blue);
 box(root,[26,25,59],[sx,sy,39.5],m.black);
 ring(root,2.05,6,12,[sx,sy,76],m.steel,'z');
 const striker=new THREE.Group();striker.position.set(sx,sy,0);root.add(striker);
 cylinder(striker,2,14,[0,0,82],m.steel);
 cylinder(striker,4,4,[0,0,base-2],colors.brass);
 box(root,[18,12,2],[sx,sy,base+G.strikerStroke+1],m.steel);
 cylinder(root,2.5,25,[sx-12,sy,82.5],m.steel);
 box(root,[9,7,3],[sx-10,sy,95.5],m.metal);
 h.cable(root,[[sx,sy-10,44],[sx-45,-165,23],[-551,0,20],[-489,65,98]],m.rubber,1.8);
 h.print(root,'SPRING SNAP',[125,11],[sx+20,sy-33,23]);

 // The tape's zero and end witness are the same physical planes as the
 // microphone diaphragm and the inside cap. No scale zero offset is hidden.
 box(root,[L+12,42,6],[x+L/2,-229,21],m.metal);
 const tape=texture(4096,200,c=>{
  c.fillStyle='#f4efda';c.fillRect(0,0,4096,200);
  c.strokeStyle='#26323b';c.fillStyle='#26323b';c.lineWidth=1.8;
  c.font='31px sans-serif';c.textAlign='center';
  for(let mm=0;mm<=L;mm++){
   const u=4096*mm/L,len=mm%100===0?100:mm%10===0?70:mm%5===0?49:28;
   c.beginPath();c.moveTo(u,200);c.lineTo(u,200-len);c.stroke();
   if(mm%100===0&&mm>0)c.fillText(String(mm),u,55);
  }
 });
 panel(root,[L,37],[x+L/2,-229,24.1],tape);
 for(const px of [x,end]) {
  box(root,[.7,47,1],[px,-229,25],colors.red);
  box(root,[.7,37,.8],[px,-183,25],colors.red);
 }
 h.print(root,'0  /  MOUTH PLANE',[145,10],[x+24,-267,26]);
 const plate=texture(1100,170,c=>{
  c.fillStyle='#233c48';c.fillRect(0,0,1100,170);c.fillStyle='#eff1db';
  c.font='bold 64px monospace';c.textAlign='center';c.fillText('L = '+L.toFixed(1)+' mm',550,75);
  c.font='28px sans-serif';c.fillText('MOUTH TO INNER CLOSED FACE',550,133);
 });
 box(root,[222,37,4],[end-107,-271,23],m.black);
 panel(root,[216,33],[end-107,-271,25.1],plate);
 return {update(){striker.position.z=s.strikerMm;}};
}
