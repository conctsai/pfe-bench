// mm. The 45 mm active diameter and 60 x 80 mm housing follow the cited
// PHYWE 09007-01 envelope; the remainder is custom teaching apparatus.
export const G={beamZ:120,windowR:22.5,housingR:30,housingLength:80,shieldR:36,rail:[820,36,12],railCenter:[360,0,6],sourcePivot:[40,-30,120],leafCenter:[0,35,0],leafSize:[6,60,56]};
export const PLATE={opening:70,outer:90,centerZ:120,bodyX:10,standZ:48,standHeight:54};
export const variants={digital:{counter:'digital',timer:'digital'},mechanical:{counter:'mechanical',timer:'analog'}};
export function ringPieces(inner,outer,length,axis='z',n=32){return Array.from({length:n},(_,i)=>[-length/2,length/2].flatMap(t=>[inner,outer].flatMap(r=>[i,i+1].map(k=>{const a=k*Math.PI*2/n,p=[r*Math.cos(a),r*Math.sin(a),t];return axis==='x'?[t,p[0],p[1]]:p;}))));}
export function plateParts(thickness){return [
 {type:'box',size:[thickness,70,70],pos:[0,0,120],tag:'sample',material:'sample'},
 {type:'box',size:[10,10,90],pos:[0,-40,120],tag:'frame',material:'black'},
 {type:'box',size:[10,10,90],pos:[0,40,120],tag:'frame',material:'black'},
 {type:'box',size:[10,70,10],pos:[0,0,80],tag:'frame',material:'black'},
 {type:'box',size:[10,70,10],pos:[0,0,160],tag:'frame',material:'black'},
 {type:'box',size:[6,6,54],pos:[0,0,48],tag:'stem',material:'metal'},
 {type:'box',size:[24,90,6],pos:[0,0,18],tag:'bridge',material:'black'},
 ...[-36,36].map(y=>({type:'box',size:[24,18,15],pos:[0,y,7.5],tag:'foot',material:'black'})),
 {type:'box',size:[10,22,12],pos:[0,0,171],tag:'grip',material:'black'},
 ...[-39,39].flatMap(y=>[80,160].map(z=>({type:'box',size:[1.2,3.3,3.3],pos:[-5.55,y,z],tag:'fastener-envelope',material:'metal'})))
 ];}
export function staticParts(){return [
 {type:'box',size:[1100,560,24],pos:[340,0,-12],tag:'table',material:'bench'},
 {type:'box',size:G.rail,pos:G.railCenter,tag:'rail',material:'metal'},
 {type:'box',size:[280,100,105],pos:[320,-184,52.5],tag:'counter',material:'black'},
 ...[[210,10],[270,7],[320,7],[385,10]].flatMap(([x,r])=>[{type:'cylinder',r:r+.7,length:10,axis:'y',pos:[x,-241,25],tag:'knob-envelope',material:'black'},{type:'cylinder',r:3,length:8,axis:'y',pos:[x,-236,25],tag:'knob-shaft',material:'steel'}])
 ];}
export function sourceParts(){const p=[
 {type:'box',size:[78,80,12],pos:[0,0,18],tag:'base',material:'black'},
 {type:'box',size:[22,24,66],pos:[0,0,57],tag:'post',material:'metal'},
 {type:'cylinder',r:30,length:20,axis:'x',pos:[-10,0,120],tag:'shield-body',material:'metal'},
 {type:'box',size:[50,40,8],pos:[20,-15,86],tag:'hinge-arm',material:'metal'},
 {type:'cylinder',r:4,length:70,pos:[40,-30,122],tag:'hinge-pin',material:'steel'},
 {type:'cylinder',r:4,length:10,pos:[40,-30,162],tag:'hinge-shaft',material:'steel'},
 {type:'cylinder',r:9,length:10,pos:[40,-30,163],tag:'hinge-control',material:'black'}
 ];for(const v of ringPieces(6,30,15,'x'))p.push({type:'hull',vertices:v,pos:[7.5,0,120],tag:'shield-front',material:'metal'});for(const v of ringPieces(6,24,12,'x'))p.push({type:'hull',vertices:v,pos:[21,0,120],tag:'aperture',material:'steel'});return p;}
export function detectorParts(s){return [
 {type:'box',size:[94,80,12],pos:[0,0,18],tag:'base',material:'black'},
 ...ringPieces(5.15,8,40).map(vertices=>({type:'hull',vertices,pos:[40,0,44],tag:'sleeve',material:'black'})),
 {type:'cylinder',r:5,length:s.detector.z-78,pos:[40,0,s.detector.z/2+3],tag:'post',material:'metal'},
 {type:'box',size:[20,90,8],pos:[40,0,s.detector.z-40],tag:'clamp',material:'black'},
 {type:'cylinder',r:30,length:80,axis:'x',pos:[40,s.detector.y,s.detector.z],tag:'tube',material:'metal'},
 ...ringPieces(30.2,36,80,'x').map(vertices=>({type:'hull',vertices,pos:[40,s.detector.y,s.detector.z],tag:'detector-shield',material:'lead'})),
 ...ringPieces(22.5,36,4,'x').map(vertices=>({type:'hull',vertices,pos:[-2,s.detector.y,s.detector.z],tag:'detector-front',material:'lead'})),
 {type:'cylinder',r:36,length:6,axis:'x',pos:[83,s.detector.y,s.detector.z],tag:'detector-back',material:'lead'},
 {type:'cylinder',r:8.7,length:10,axis:'y',pos:[40,-25,52],tag:'height-knob',material:'black'},
 {type:'cylinder',r:3,length:20,axis:'y',pos:[40,-13,52],tag:'height-shaft',material:'steel'},
 {type:'cylinder',r:8.7,length:10,axis:'y',pos:[40,-56,s.detector.z-40],tag:'lateral-knob',material:'black'},
 {type:'cylinder',r:3,length:12,axis:'y',pos:[40,-48,s.detector.z-40],tag:'lateral-shaft',material:'steel'}
 ];}
export function leafParts(){const p=[{type:'box',size:G.leafSize,pos:G.leafCenter,tag:'leaf',material:'lead'},...[-24,24].map(z=>({type:'box',size:[1.2,3.7,3.7],pos:[3.55,35,z],tag:'fastener-envelope',material:'metal'}))];for(const v of ringPieces(4.2,6.2,60,'z'))p.push({type:'hull',vertices:v,pos:[0,0,0],tag:'hinge-barrel',material:'black'});return p;}
