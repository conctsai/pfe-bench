// Reader-side arithmetic for native graduations, not an inverse of jaw poses.
// The structured marks have exactly the least count readable on the engraved
// scale. No hidden index correction is known here or in the reference policy.
export function readSpanMarks({mainMM,coincidentDivision}) {
 if(!Number.isInteger(mainMM)||!Number.isInteger(coincidentDivision)||coincidentDivision<0||coincidentDivision>10)
  throw Error('Invalid native length marks');
 return Math.round((mainMM+.1*coincidentDivision)*10)/10;
}
export function readHMarks({sleeveHalfMM,thimbleDivision}) {
 if(!Number.isFinite(sleeveHalfMM)||!Number.isInteger(2*sleeveHalfMM)||!Number.isInteger(thimbleDivision)||thimbleDivision<0||thimbleDivision>50)
  throw Error('Invalid native micrometer marks');
 return Math.round((sleeveHalfMM+.01*thimbleDivision)*100)/100;
}
export const spanReadingView=d=>({target:[570+d.lengthMM+4.5,181+d.widthMM/2+69,44.5],horizontal:0,vertical:82,zoom:24});
export const hReadingView=(d,empty=false)=>({target:[570+.57*d.lengthMM,181-d.widthMM/2-21-(empty?40:0),empty?170:172.5],horizontal:0,vertical:0,zoom:27});
export const hContactView=(d,empty=false)=>({target:[570+.57*d.lengthMM,181-d.widthMM/2-8-(empty?40:0),130.5],horizontal:18,vertical:18,zoom:7});
export const hFeedView=d=>({target:[570+.57*d.lengthMM,181-d.widthMM/2-68,109],horizontal:0,vertical:48,zoom:5});
