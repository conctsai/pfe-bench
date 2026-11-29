// Stable neutral absorbing film on the protective detector cover.
// No random draws, specimen information, display numbers or answer inputs.
// Position is in physical detector-pixel coordinates (8 um pitch).
const center=448,sigma=15,peakOpticalDepth=-Math.log(.60);
export function windowTransmission(pixel) {
 const thickness=Math.exp(-.5*((pixel-center)/sigma)**2);
 return Math.exp(-peakOpticalDepth*thickness);
}
export function pixelTransmission(pixel) {
 // Pixel-average Beer-Lambert transmission, eight sub-pixel quadrature points.
 let sum=0;
 for(let j=0;j<8;j++)sum+=windowTransmission(pixel-.5+(j+.5)/8);
 return sum/8;
}
