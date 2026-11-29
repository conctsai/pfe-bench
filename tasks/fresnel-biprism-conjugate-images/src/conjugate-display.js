import {C} from './conjugate-geometry.js';

export const eyepieceView=s=>({horizontal:0,vertical:7,zoom:6.4,
 target:[s.screenX,C.viewerY-.3,98]});
export const lensView=s=>({horizontal:12,vertical:18,zoom:7,
 target:[s.lensX,-84,95]});
export const scaleView=s=>({horizontal:77,vertical:52,zoom:21,
 target:[s.screenX+24,-46,83]});
export const mechanismView=s=>({horizontal:65,vertical:38,zoom:10,
 target:[s.screenX+12,-21,98]});
export const railView=s=>({horizontal:0,vertical:18,zoom:3.8,
 target:[(s.screenX+s.lensX)/2,-54,52]});

export function drawEyepiece(c,m) {
 c.fillStyle='#142127';c.fillRect(0,0,1600,800);
 c.fillStyle='#e0e8db';c.font='38px sans-serif';c.textAlign='left';
 c.font='42px monospace';c.textAlign='left';
 c.fillText(`X  ${m.screenX.toFixed(2)} mm`,55,115);
 c.textAlign='right';c.font='29px sans-serif';
 const left=100,width=1401,top=156,height=410;
 for(let i=0;i<width;i++) {
  const b=m.field.pixels[i];c.fillStyle=`rgb(${b},${b},${b})`;
  c.fillRect(left+i,top,1,height);
 }
 c.strokeStyle='#91a8aa';c.lineWidth=2;c.strokeRect(left-2,top-2,width+4,height+4);
 const x=left+m.field.reticle;
 c.strokeStyle='#64d4cb';c.lineWidth=2;
 c.beginPath();c.moveTo(x,top);c.lineTo(x,top+height);
 c.moveTo(x-20,top+height/2);c.lineTo(x+20,top+height/2);c.stroke();
 c.fillStyle='#b9d9d2';c.font='30px sans-serif';c.textAlign='center';
 c.textAlign='left';c.font='64px monospace';
 c.fillText(`Y  ${m.micrometer.reading.toFixed(3)} mm`,65,719);
 c.font='26px sans-serif';c.textAlign='right';
}
export function drawLensPlate(c,m) {
 c.fillStyle='#ece9d9';c.fillRect(0,0,640,440);
 c.fillStyle='#243841';c.textAlign='center';c.font='64px sans-serif';
 c.font='59px monospace';c.fillText(`X ${m.lensX.toFixed(2)}`,320,249);
 c.font='40px sans-serif';c.fillText('mm',320,304);
}
export function drawPrismPlate(c,m) {
 c.fillStyle='#ece9d9';c.fillRect(0,0,800,280);
 c.fillStyle='#243841';c.textAlign='center';c.font='64px monospace';c.fillText(`X ${m.prismX.toFixed(2)} mm`,400,207);
}
