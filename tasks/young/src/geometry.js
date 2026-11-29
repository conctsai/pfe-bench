export function dimensions(s){const wx=-350,wy=400,pz=265,mx=wx+90,py=wy-s.arm,mz=pz+38;return {wx,wy,pz,mx,py,mz,ry:py-s.distance,wireBottom:280,wireTop:280+s.length,panTop:60,rulerBottom:55};}
export function fixtures(s){const L=s.layout,top=L.wireTop+42,posts=[L.wx-150,L.wx+150],parts=[
 {id:'floor',type:'box',size:[3200,3600,20],p:[0,0,-80],m:'floor'},
 {id:'bench',type:'box',size:[1700,2000,32],p:[0,-50,-16],m:'bench'},
 {id:'frame:base',type:'box',size:[410,260,18],p:[L.wx,L.wy,9],m:'green'},
 {id:'frame:top',type:'box',size:[360,60,30],p:[L.wx,L.wy+50,top],m:'green'},
 {id:'upper:brace',type:'box',size:[52,110,26],p:[L.wx,L.wy+15,L.wireTop+40],m:'green'},
 {id:'upper:clamp',type:'cylinder',radius:13,length:54,p:[L.wx,L.wy,L.wireTop+27],m:'steel'},
 {id:'wire:envelope',type:'cylinder',radius:s.diameter/2,length:s.length+9,p:[L.wx,L.wy,L.wireTop-(s.length+9)/2],m:null},
 ...(s.micrometer?[
  {id:'wire:tag-stem',type:'box',size:[36,.8,3],p:[L.wx+27,L.wy-5,L.wireTop+27],m:'steel'},
  {id:'wire:tag',type:'box',size:[80,.8,15],p:[L.wx+85,L.wy-5,L.wireTop+27],m:'white'}
 ]:[]),
 {id:'saddle',type:'box',size:[320,22,14],p:[L.wx,L.py,L.pz-7],m:'green'},
 {id:'dashpot:base',type:'box',size:[46,46,8],p:[L.wx+110,L.wy,22],m:'green'},
 {id:'dashpot:body',type:'tube',radius:14,inner:5,length:27,p:[L.wx+110,L.wy,39.5],m:'black'},
 {id:'ruler:base',type:'box',size:[180,100,12],p:[L.mx+70,L.ry-10,6],m:'green'},
 {id:'ruler:post',type:'box',size:[12,18,530],p:[L.mx+70,L.ry-10,277],m:'metal'},
 {id:'ruler',type:'box',size:[s.instrument.readout==='telescope'?38:112,6,484],p:[L.mx+70,L.ry-3,295],m:'white'},
 {id:'source:base',type:'box',size:[150,160,12],p:[L.mx-70,L.ry-40,6],m:'green'},
 {id:'source:column',type:'cylinder',radius:12,length:L.mz-60,p:[L.mx-70,L.ry-35,(L.mz-60)/2+12],m:'metal'},
 {id:'source:head',type:'box',size:[70,90,20],p:[L.mx-70,L.ry-35,L.mz-40],m:'green'},
 {id:'certificate',type:'box',size:[260,140,4],p:[-75,170,4],m:'metal'},
 {id:'rack',type:'box',size:[380,115,10],p:[350,160,5],m:'wood'},
 ];
 for(const x of [-105,105])parts.push({id:'guide',type:'cylinder',radius:4,length:260,p:[L.wx+x,L.wy+50,150],m:'steel'},{id:'guide:base',type:'cylinder',radius:10,length:8,p:[L.wx+x,L.wy+50,22],m:'green'});parts.push({id:'guide:top',type:'box',size:[320,20,14],p:[L.wx,L.wy+50,275],m:'green'});
 for(const x of posts){parts.push({id:'post',type:'cylinder',radius:15,length:top-24,p:[x,L.wy+50,(top-24)/2+18],m:'steel'},{id:'saddle:arm',type:'box',size:[24,L.wy+50-L.py+22,14],p:[x,(L.wy+50+L.py)/2,L.pz-7],m:'green'});}
 return parts;
}
export function panParts(s){const L=s.layout;return [
 {id:'tray',type:'cylinder',radius:73,length:10,p:[0,0,-5],m:'metal'},
 {id:'lower:chuck',type:'cylinder',radius:12,length:40,p:[0,0,L.wireBottom-L.panTop-20],m:'steel'},
 {id:'crossbar',type:'box',size:[170,18,14],p:[0,0,L.wireBottom-L.panTop-22],m:'metal'},
 {id:'lever:pad',type:'box',size:[110,22,14],p:[40,0,L.wireBottom-L.panTop-22],m:'metal'},
 ...[-78,78].map(x=>({id:'strap',type:'box',size:[8,14,L.wireBottom-L.panTop-29],p:[x,0,(L.wireBottom-L.panTop-29)/2],m:'steel'})),
 {id:'guide:crossbar',type:'box',size:[192,12,8],p:[0,50,40],m:'metal'},
 ...[-55,55].map(x=>({id:'guide:strut',type:'box',size:[10,12,40],p:[x,50,20],m:'metal'})),
 ...[-105,105].map(x=>({id:'guide:bushing',type:'tube',radius:10,inner:4.3,length:18,p:[x,50,40],m:'black'})),
 {id:'dashpot:link',type:'box',size:[45,12,6],p:[92.5,0,2],m:'metal'},
 {id:'dashpot:rod',type:'cylinder',radius:4,length:26,p:[110,0,-14],m:'steel'}
 ];}
export function weightGeometry(mass){return {radius:32,height:mass/(8.0e-6*Math.PI*32**2),footRadius:1,footOrbit:24};}

export function leverParts(s){return [
 {id:'front',type:'box',size:[62,16,3],p:[0,0,8.5],m:'metal',mass:.008},
 {id:'rear',type:'box',size:[24,s.arm+7,3],p:[0,s.arm/2,8.5],m:'metal',mass:.008},
 ...[-24,24].map(x=>({id:'front-foot',type:'ball',radius:2,p:[x,0,0],m:'steel',mass:.001})),
 {id:'rear-foot',type:'ball',radius:2,p:[0,s.arm,0],m:'steel',mass:.001},
 ...[[-24,0],[24,0],[0,s.arm]].map(([x,y])=>({id:'leg',type:'cylinder',radius:1.3,length:7,p:[x,y,3.5],m:'steel',mass:.0005})),
 {id:'mirror:stem',type:'box',size:[8,8,14],p:[0,4,17],m:'metal',mass:.003},
 {id:'mirror:shaft',type:'cylinder',axis:'x',radius:3,length:22,p:[39,2,36],m:null,mass:.001},
 {id:'mirror:knob',type:'cylinder',axis:'x',radius:8,length:10,p:[52,2,36],m:null,mass:.003},
 {id:'mirror:body',type:'box',size:[64,4,49],p:[0,2,36],m:'green',mass:.015},
 ];}
