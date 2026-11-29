// Geometry is in mm; mechanics is in SI. X = lateral, Y = depth, Z = up.
const freeze = o => { if(o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };
export const G = freeze({
 g:9.80665,
 angle:{min:-6,max:6,pitch:2,resolution:.01,stop:9},
 armPitch:10, armResolution:.1, armBacklash:.8,
 sampleInterval:.002, integrationStep:.002,
 voltageResolution:.002, cursorResolution:.002, cursorPitch:.2,
 scopeSpans:[2,5,10,20], scopeRanges:[.1,.5,1,2],
 sources:['PEND','DARK','A +1 deg','A -1 deg','B +1 deg','B -1 deg','TIME',
  'MOUNT','R0','R1','R2','R3'],
 cubic:500, mountStiffness:3.5, fringePitchMm:.4, mountTravelMm:12,
 foilMassG:.0400,loadMax:10,
 tolerance:{relative:.04,absolute:.025},
 layouts:{
  bench:{
   length:400, rodMass:.0400, bobMass:.2400, bobRadius:30, bobThickness:10,
   pivots:[[390,20,590],[690,20,590]], separation:300,
   arm:{min:160,max:300,initial:250},
   base:{size:[550,240,38],center:[540,25,31]},
   frame:{left:280,right:800,back:66,top:626}, floorTop:50,
   console:{center:[996,-15,300],size:[332,100,486],faceY:-66},
   screen:[996,-70.5,436], screenSize:[300,180],
   color:'#315c69'
  },
  module:{
   length:320, rodMass:.0300, bobMass:.1800, bobRadius:26, bobThickness:10,
   pivots:[[425,0,558],[675,0,558]], separation:250,
   arm:{min:120,max:245,initial:200},
   base:{size:[560,250,96],center:[550,35,60]},
   frame:{left:290,right:810,back:58,top:595}, floorTop:200,
   console:{center:[1004,-15,300],size:[332,100,486],faceY:-66},
   screen:[1004,-70.5,436], screenSize:[300,180],
   color:'#b4a17b'
  }
 }
});
export const FRONT = freeze({horizontal:10,vertical:13,zoom:.98,target:[680,0,330]});
export const layoutFor = variant => G.layouts[variant];
export function inertia(L) {
 const l=L.length/1000, r=L.bobRadius/1000;
 return L.rodMass*l*l/3 + L.bobMass*(l*l+r*r/2);
}
export function massMoment(L) { return (L.rodMass/2+L.bobMass)*L.length/1000; }
export function clearance(L,maxAngle=G.angle.stop) {
 const lateral=L.length*Math.sin(Math.abs(maxAngle)*Math.PI/180);
 return {
  betweenBobs:L.separation-2*lateral-2*L.bobRadius,
  belowBobs:L.pivots[0][2]-L.length-L.bobRadius-L.floorTop,
  toFrame:Math.min(L.pivots[0][0]-L.frame.left,L.frame.right-L.pivots[1][0])-lateral-L.bobRadius-10,
  springMinimum:L.separation-2*L.arm.max*Math.sin(Math.abs(maxAngle)*Math.PI/180)
 };
}
