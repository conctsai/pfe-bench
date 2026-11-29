// Share the LCD's decimal rounding with numeric readback (including negative
// half steps and signed zero). Apply the unrounded ZERO offset before rounding.
export function digitalReadout({opening,zeroError,displayZero}){
 return (opening+zeroError-displayZero).toFixed(3);
}
