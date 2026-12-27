// The letters of Times, Helvetica and Symbol, the fonts that every reader of PDF has.

export type Face = "serif" | "sans";

/** The widths of Times, in thousandths of its size. */
const TIMES = widthsOf(
  "0500 1500 2500 3500 4500 5500 6500 7500 8500 9500 !333 #500 $500 %833 &778 '180 (333 )333 *500 +564 ,250 -333 .250 /278 :278 ;278 <564 =564 >564 ?444 @921 A722 B667 C667 D722 E611 F556 G722 H722 I333 J389 K722 L611 M889 N722 O722 P556 Q722 R667 S556 T611 U722 V722 W944 X722 Y722 Z611 [333 ]333 _500 a444 b500 c444 d500 e444 f333 g500 h500 i278 j278 k500 l278 m778 n500 o500 p500 q500 r333 s389 t278 u500 v500 w722 x500 y500 z444 °400 ²300 ³300",
);
/** And those of Helvetica, which Arial has too. */
const HELVETICA = widthsOf(
  "0556 1556 2556 3556 4556 5556 6556 7556 8556 9556 !278 #556 $556 %889 &667 '191 (333 )333 *389 +584 ,278 -333 .278 /278 :278 ;278 <584 =584 >584 ?556 @1015 A667 B667 C722 D722 E667 F611 G778 H722 I278 J500 K667 L556 M833 N722 O778 P667 Q778 R722 S667 T611 U722 V667 W944 X667 Y667 Z611 [278 ]278 _556 a556 b556 c500 d556 e556 f278 g556 h556 i222 j222 k500 l222 m833 n556 o556 p556 q556 r333 s500 t278 u556 v500 w722 x500 y500 z500 °400 ²333 ³333 ±584 ×584 –556 …1000",
);

function widthsOf(list: string): Record<string, number> {
  return Object.fromEntries(
    list.split(" ").map((own) => [own[0], Number(own.slice(1)) / 1000]),
  );
}

/** The Symbol font's codes and widths, for what Times lacks. */
const SYMBOL: Record<string, [code: number, width: number]> = {
  "−": [0x2d, 0.549],
  π: [0x70, 0.549],
  α: [0x61, 0.631],
  β: [0x62, 0.549],
  γ: [0x67, 0.411],
  δ: [0x64, 0.494],
  ε: [0x65, 0.439],
  θ: [0x71, 0.521],
  λ: [0x6c, 0.549],
  μ: [0x6d, 0.576],
  ρ: [0x72, 0.549],
  σ: [0x73, 0.603],
  τ: [0x74, 0.439],
  φ: [0x6a, 0.603],
  ω: [0x77, 0.686],
  Δ: [0x44, 0.612],
  Σ: [0x53, 0.592],
  Ω: [0x57, 0.768],
};

/** Where WinAnsi differs from Unicode. */
const CODES: Record<string, number> = {
  "–": 0x96,
  "—": 0x97,
  "‘": 0x91,
  "’": 0x92,
  "“": 0x93,
  "”": 0x94,
  "…": 0x85,
  "€": 0x80,
  "‰": 0x89,
};

/** How wide text is, in parts of its size. */
export const wideOf = (text: string, face: Face = "serif"): number =>
  [...text].reduce((sum, char) => sum + charOf(char, face).width, 0);

/** Whether the fonts of a PDF have all letters of a text. */
export const hasLetters = (text: string): boolean =>
  [...text].every((char) => char === "?" || charOf(char).code !== 63);

/** A narrow space, as between the thousands of a number. */
const NARROW = /[\u2009\u202f]/;

export function charOf(
  char: string,
  face: Face = "serif",
): { code: number; symbol: boolean; width: number } {
  const symbol = SYMBOL[char];
  if (symbol) return { code: symbol[0], symbol: true, width: symbol[1] };
  if (NARROW.test(char)) return { code: 32, symbol: false, width: 0.17 };
  const code = CODES[char] ?? char.codePointAt(0)!;
  const known = (code >= 0x20 && code < 0x7f) || (code > 0x7f && code < 0x100);
  const [widths, space] = face === "sans" ? [HELVETICA, 0.278] : [TIMES, 0.25];
  return {
    // Outside what the fonts have, a question mark, as an old printer would.
    code: known ? code : 63,
    symbol: false,
    // A letter with an accent is as wide as the letter.
    width:
      char === " " ? space : (widths[char] ?? widths[char.normalize("NFD")[0]] ?? 0.5),
  };
}
