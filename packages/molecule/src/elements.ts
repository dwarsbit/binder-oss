// The elements: how much each weighs, and how many bonds it makes.

export interface Element {
  symbol: string;
  number: number;
  /** Its mean weight, in grams per mole (IUPAC, abridged). */
  weight: number;
  /** The weight of its most common isotope, for mass spectrometry. */
  exact: number;
}

/** In the order of the periodic table. */
const TABLE =
  "H 1.008 1.007825|He 4.0026 4.0026033|Li 6.94 7.0160045|Be 9.012 9.0121822|" +
  "B 10.81 11.0093054|C 12.011 12|N 14.007 14.003074|O 15.999 15.9949146|" +
  "F 18.998 18.9984032|Ne 20.18 19.9924402|Na 22.99 22.9897693|Mg 24.305 23.9850417|" +
  "Al 26.982 26.9815386|Si 28.085 27.9769265|P 30.974 30.9737616|S 32.06 31.972071|" +
  "Cl 35.45 34.9688527|Ar 39.948 39.9623831|K 39.098 38.9637067|Ca 40.078 39.962591|" +
  "Sc 44.956 44.9559119|Ti 47.867 47.9479463|V 50.944 50.9439595|" +
  "Cr 51.996 51.9405075|Mn 54.938 54.9380451|Fe 55.845 55.9349375|" +
  "Co 58.933 58.933195|Ni 58.693 57.9353429|Cu 63.546 62.9295975|" +
  "Zn 65.38 63.9291422|Ga 69.723 68.9255736|Ge 72.63 73.9211778|" +
  "As 74.922 74.9215965|Se 78.971 79.9165213|Br 79.904 78.9183371|" +
  "Kr 83.798 83.911507|Rb 85.468 84.9117897|Sr 87.62 87.9056121|Y 88.906 88.9058483|" +
  "Zr 91.224 89.9047044|Nb 92.906 92.9063781|Mo 95.95 97.9054082|Tc 98 97.907212|" +
  "Ru 101.07 101.9043493|Rh 102.906 102.905504|Pd 106.42 105.903486|" +
  "Ag 107.868 106.905097|Cd 112.414 113.9033585|In 114.818 114.903878|" +
  "Sn 118.711 119.9021947|Sb 121.76 120.9038157|Te 127.6 129.9062244|" +
  "I 126.904 126.904473|Xe 131.293 131.9041535|Cs 132.905 132.9054519|" +
  "Ba 137.327 137.9052472|La 138.906 138.9063533|Ce 140.116 139.9054387|" +
  "Pr 140.908 140.9076528|Nd 144.242 141.9077233|Pm 145 144.912749|" +
  "Sm 150.36 151.9197324|Eu 151.964 152.9212303|Gd 157.25 157.9241039|" +
  "Tb 158.925 158.9253468|Dy 162.5 163.9291748|Ho 164.93 164.9303221|" +
  "Er 167.26 165.9302931|Tm 168.934 168.9342133|Yb 173.045 173.9388621|" +
  "Lu 174.967 174.9407718|Hf 178.49 179.94655|Ta 180.948 180.9479958|" +
  "W 183.84 183.9509312|Re 186.207 186.9557531|Os 190.23 191.9614807|" +
  "Ir 192.217 192.9629264|Pt 195.084 194.9647911|Au 196.967 196.9665687|" +
  "Hg 200.592 201.970643|Tl 204.38 204.9744275|Pb 207.2 207.9766521|" +
  "Bi 208.98 208.9803987|Po 209 208.9824304|At 210 209.987148|Rn 222 222.0175706|" +
  "Fr 223 223.0197359|Ra 226 226.0254026|Ac 227 227.0277521|Th 232.038 232.0380553|" +
  "Pa 231.036 231.035884|U 238.029 238.0507882|Np 237 236.04657|Pu 244 238.0495599|" +
  "Am 243 241.0568291|Cm 247 243.0613891|Bk 247 247.070307|Cf 251 249.0748535|" +
  "Es 252 252.08298|Fm 257 257.095105|Md 258 258.098431|No 259 259.10103|" +
  "Lr 262 262.10963|Rf 267 267.12153|Db 268 268.12545|Sg 269 271.13347|" +
  "Bh 270 270.13362|Hs 269 269.13406|Mt 278 278.15481|Ds 281 281.16206|" +
  "Rg 281 281.16537|Cn 285 285.17411|Nh 284 284.17873|Fl 289 289.19042|" +
  "Mc 288 288.19274|Lv 293 293.20449|Ts 292 292.20746|Og 294 294.21392";

export const ELEMENTS: readonly Element[] = TABLE.split("|").map((own, n) => {
  const [symbol, weight, exact] = own.split(" ");
  return { symbol, number: n + 1, weight: Number(weight), exact: Number(exact) };
});
const BY_SYMBOL = new Map(ELEMENTS.map((element) => [element.symbol, element]));

export const elementOf = (symbol: string): Element | undefined => BY_SYMBOL.get(symbol);

/** How many bonds an atom makes. More than one number: the first that is enough. */
const VALENCES: Record<string, readonly number[]> = {
  H: [1],
  He: [0],
  Be: [2],
  B: [3],
  C: [4],
  N: [3],
  O: [2],
  F: [1],
  Ne: [0],
  Al: [3],
  Si: [4],
  P: [3, 5],
  S: [2, 4, 6],
  Cl: [1, 3, 5, 7],
  Ar: [0],
  Ga: [3],
  Ge: [4],
  As: [3, 5],
  Se: [2, 4, 6],
  Br: [1, 3, 5, 7],
  Kr: [0],
  Sb: [3, 5],
  Te: [2, 4, 6],
  I: [1, 3, 5, 7],
  Xe: [0, 2, 4, 6],
};
/** What organic chemists draw. We don't judge the bonds of metals. */
const JUDGED = new Set("H B C N O F Si P S Cl Ge As Se Br Te I".split(" "));

/** The numbers of bonds an atom can have; null for a metal. */
export function valencesOf(symbol: string, charge = 0): readonly number[] | null {
  const element = elementOf(symbol);
  if (!element || !JUDGED.has(symbol)) return null;
  // An atom with a charge bonds as the element with as many electrons: N⁺ as C, O⁻ as F.
  const like = ELEMENTS[element.number - 1 - charge]?.symbol;
  return like ? (VALENCES[like] ?? null) : [0];
}

/** The hydrogens that chemists leave out: what is missing from the first number that is enough. */
export function hydrogensOf(symbol: string, bonds: number, charge = 0): number {
  const valences = valencesOf(symbol, charge);
  if (!valences || symbol === "H") return 0;
  const enough = valences.find((one) => one >= bonds);
  return enough === undefined ? 0 : enough - bonds;
}

/** The most bonds an atom takes; null for one we don't judge. */
export const mostBonds = (symbol: string, charge = 0): number | null =>
  valencesOf(symbol, charge)?.at(-1) ?? null;
