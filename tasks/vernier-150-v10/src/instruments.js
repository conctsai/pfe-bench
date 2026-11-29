export const INSTRUMENTS=Object.freeze({
 'vernier-150':{id:'vernier-150',label:'Vernier caliper · 150 mm',kind:'vernier',range:150,resolution:.02},
 'vernier-200':{id:'vernier-200',label:'Vernier caliper · 200 mm',kind:'vernier',range:200,resolution:.02},
 'digital-150':{id:'digital-150',label:'Digital caliper · 150 mm',kind:'digital',range:150,resolution:.01},
 'digital-200':{id:'digital-200',label:'Digital caliper · 200 mm',kind:'digital',range:200,resolution:.01},
});
export const VERNIER_DIVISIONS=Object.freeze([10,20,50]);
export function vernierScaleSpec(divisions=50){
 if(!VERNIER_DIVISIONS.includes(divisions))throw Error('vernierDivisions must be 10, 20 or 50');
 return Object.freeze({divisions,resolution:1/divisions,pitch:(divisions-1)/divisions,span:divisions-1,majorEvery:5,minReadZoom:8*divisions});
}
export function instrument(params={}){
 const base=INSTRUMENTS[params.model??'vernier-150'];if(!base)throw Error('Unknown instrument model');
 if(base.kind==='digital'){
  if(params.vernierDivisions!==undefined)throw Error('Digital calipers have no vernierDivisions');
  return {...base,vernier:null,vernierDivisions:null};
 }
 const vernier=vernierScaleSpec(params.vernierDivisions===undefined?50:params.vernierDivisions);
 return {...base,resolution:vernier.resolution,vernierDivisions:vernier.divisions,vernier};
}
export function variantKey(params={}){const s=instrument(params);return s.kind==='vernier'?`${s.id}-v${s.vernierDivisions}`:s.id;}
export function readingTolerance(spec){return spec.resolution/2+1e-8;}
export function dimensionTolerance(spec){return Math.max(.02,spec.resolution);}
export function onReadingGrid(value,spec){return Math.abs(value/spec.resolution-Math.round(value/spec.resolution))<1e-7;}
// Index of the nearest aligned mark; N itself handles carry and negative zero error.
export function alignmentIndex(reading,spec){return Math.round((reading-Math.floor(reading))/spec.resolution);}

// Shared solids, in instrument millimetres, used by renderer and collision world.
export const SLIDER_FRAME=[
 {size:[55,8,1.3],position:[25,14,-.4]},
 {size:[55,4,3.6],position:[25,-2,-2.3]},
 {size:[4,10,1.2],position:[52,5,1]},
 {size:[4,10,1.4],position:[52,5,-5.1]},
];
export const FIXED_NECK={size:[5.5,2,4],position:[-1.25,1,1]};
export const DIGITAL_HOUSING={size:[52,24,7],position:[30,10,4.5]};
export function backParts(sign){return [
 {size:[8,18,4],position:[-sign*4,9,-6.3]},
 {size:[8,2,6],position:[-sign*4,19,-3.3]},
];}
export const PUBLIC_MODEL_INFO=Object.values(INSTRUMENTS).map(x=>({...x}));

export const FIXED_UPPER_LINK={size:[5.5,1,3],position:[-1.25,-.5,1.6]};
