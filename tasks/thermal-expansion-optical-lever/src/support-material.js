// Prescribed teaching material, copied from SUPPORT_MATERIAL_CURVE.json.
// Typical published heating-curve background, NOT a batch certificate.
// Cooling uses the same single-valued cumulative law by explicit convention.
export const SUPPORT_CURVE = Object.freeze([
 [19,-.03796],[20,-.02582],[22,0],[25,.03516],[30,.06572],[40,.01641],
 [50,-.18192],[60,-.46267],[70,-.79676],[80,-1.19756],[85,-1.40943],
].map(Object.freeze));
export const SUPPORT_MATERIAL=Object.freeze({
 conductivityWPerMK:1.46,densityKgPerM3:2530,heatCapacityJPerKgK:800,
});
export function cumulativeSupportStrain(T) {
 if(!Number.isFinite(T) || T<19-1e-7 || T>85+1e-7)throw Error('Support temperature outside constitutive range');
 // Tiny endpoint extrapolation admits floating-point roundoff, not clipping.
 let i=0;
 while(i<SUPPORT_CURVE.length-2 && T>SUPPORT_CURVE[i+1][0])i++;
 const [a,ea]=SUPPORT_CURVE[i],[b,eb]=SUPPORT_CURVE[i+1];
 return (ea+(eb-ea)*(T-a)/(b-a))*1e-6;
}
export const supportStrain=(T,referenceC)=>cumulativeSupportStrain(T)-cumulativeSupportStrain(referenceC);
export function integratedSupportExtensionMm(temperatures,lengthsMm,referenceC) {
 if(temperatures.length!==lengthsMm.length)throw Error('Mismatched support cells');
 return temperatures.reduce((sum,T,i)=>sum+lengthsMm[i]*supportStrain(T,referenceC),0);
}
