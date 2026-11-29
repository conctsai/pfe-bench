export const OPTICS={pixels:1200,field:.0024,NA:.04,wavelength:550e-9};
export const MECHANICS={focusMin:-.00025,focusMax:.00025,stageMin:-.0005,stageMax:.0005,tubeRadius:13,tubeLength:150,tubeCentre:[280,-70,185],flangeYs:[-145,5],stopYs:[-147.25,7.25],stageCentre:[280,-80,145],stageSize:[40,20,8],stageStops:[139.5,150.5]};
export function mechanism(s){const z=185+s.gap*500;return {z,postHeight:z-169,postCentre:(129+z)/2};}
export function annulusHull(inner,outer,y,half,angle0,angle1){const p=[];for(const yy of [y-half,y+half])for(const [r,a]of [[inner,angle0],[outer,angle0],[outer,angle1],[inner,angle1]])p.push(r*Math.cos(a),yy,r*Math.sin(a));return p;}
export function opticalSpots(s){
 if(!s.lamp)return [];const {pixels,field,NA,wavelength}=OPTICS,scale=pixels/field,out=[];
 for(const d of s.drops){if(!d.active)continue;const x=d.x,z=d.z-(s.gap/2+s.stage),u=pixels/2+x*scale,v=pixels/2-z*scale;if(x*x+z*z>(field*.485)**2)continue;const sigma=Math.sqrt((.21*wavelength/NA)**2+(.5*NA*(d.y-s.focus))**2+d.radius*d.radius/4)*scale,flux=6000*(d.radius/1e-6)**2,peak=flux/(2*Math.PI*sigma*sigma);if(peak<3)continue;out.push({id:d.id,u,v,sigma,flux,peak});}
 return out;
}
// Private author reader of native pixel centroids; no microscopic position,
// radius, charge, or velocity is part of the Agent response.
export function readSpot(s,id){const spots=opticalSpots(s),p=spots.find(x=>x.id===id);if(!p)return null;if(Math.hypot(p.u-OPTICS.pixels/2,p.v-OPTICS.pixels/2)+3*p.sigma>OPTICS.pixels*.485)return null;if(spots.some(q=>q.id!==id&&q.peak>p.peak*.15&&Math.hypot(q.u-p.u,q.v-p.v)<2.5*Math.hypot(q.sigma,p.sigma)))return null;return {id,u:Math.round(p.u/3)*3,v:Math.round(p.v/3)*3,sigma:Math.round(p.sigma*10)/10,peak:Math.round(p.peak)};}
export function readVoltage(s){return Math.round(s.voltage/(s.instrument.readout==='analog'?1:.1))*(s.instrument.readout==='analog'?1:.1);}
export function readClock(s){return Math.round(s.clock/(s.instrument.readout==='analog'?.1:.01))*(s.instrument.readout==='analog'?.1:.01);}
export function knownReadings(s){return {temperature:Math.round(s.temperature*10)/10,pressure:Math.round(s.pressure/10)*10,oilDensity:Math.round(s.oilDensity*10)/10,gap:Math.round(s.gap*1e6)/1e6};}
