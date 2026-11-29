// Two unbuffered RC sections: the second capacitor loads the first node.
export function ladderRates(input, middle, output, section) {
  const firstA = (input - middle) / section.r1Ohm;
  const secondA = (middle - output) / section.r2Ohm;
  return [(firstA - secondA) / section.c1F, secondA / section.c2F];
}
