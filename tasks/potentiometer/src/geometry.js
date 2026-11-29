// Millimetres. A 0.5 m wire per span follows the textbook eleven-wire topology.
export const G={span:500,wireRadius:.15,wireZ:28,fineY:-120,startX:-520,tapX:88,tapY:-80,tapPitch:20,board:[-200,5,8],meter:[330,35,27],controls:[320,-190,18]};
export const FIXTURES=[
 {id:'bench',size:[1200,720,24],position:[-35,35,-26],material:'bench'},
 {id:'board',size:[720,380,32],position:G.board,material:'wood'},
 {id:'panel',size:[704,364,2],position:[-200,5,25],material:'green'},
 ...[-536,-4].map(x=>({id:'fine-stop',size:[8,48,18],position:[x,G.fineY,41],material:'black'})),
 ...[-94,134].map(y=>({id:'tap-stop',size:[48,8,20],position:[94,y,42],material:'black'}))
];
export const FINE_ENVELOPE={size:[24,46,18],z:41};
export const TAP_ENVELOPE={size:[48,20,20],x:94,z:42};
export const finePosition=s=>[G.startX+s.fine,G.fineY,FINE_ENVELOPE.z];
export const tapPosition=s=>[TAP_ENVELOPE.x,s.tapY,TAP_ENVELOPE.z];
export function tapContact(y){
 // A finite 4 mm pressure foot slides across 6 mm brass pads, without snapping.
 const index=Math.round((y-G.tapY)/G.tapPitch);if(index<0||index>10)return null;
 const offset=y-(G.tapY+index*G.tapPitch),overlap=Math.max(0,Math.min(3,offset+2)-Math.max(-3,offset-2));
 return overlap>1e-6?{index,fraction:overlap/4,resistance:.1/(overlap/4)**2}:null;
}
