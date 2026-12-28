// Molecules that people draw often, by the names they type. The rest comes from a server. Each has
// its formula, so that a test finds a typing mistake in its structure.

export interface Common {
  name: string;
  /** Other names for the same. */
  also: string[];
  smiles: string;
  formula: string;
}

const LIST = `
Water|dihydrogen oxide|O|H2O
Ammonia||N|H3N
Hydrogen peroxide||OO|H2O2
Oxygen||O=O|O2
Nitrogen||N#N|N2
Chlorine||ClCl|Cl2
Bromine||BrBr|Br2
Carbon dioxide||O=C=O|CO2
Sulfuric acid|sulphuric acid|OS(=O)(=O)O|H2O4S
Nitric acid||O[N+](=O)[O-]|HNO3
Phosphoric acid||OP(=O)(O)O|H3O4P
Hydrochloric acid|hydrogen chloride|Cl|ClH
Methane||C|CH4
Ethane||CC|C2H6
Propane||CCC|C3H8
Butane||CCCC|C4H10
Hexane||CCCCCC|C6H14
Cyclohexane||C1CCCCC1|C6H12
Ethylene|ethene|C=C|C2H4
Acetylene|ethyne|C#C|C2H2
Butadiene|1,3-butadiene, buta-1,3-diene|C=CC=C|C4H6
Benzene||C1=CC=CC=C1|C6H6
Toluene|methylbenzene|CC1=CC=CC=C1|C7H8
Styrene||C=CC1=CC=CC=C1|C8H8
Naphthalene||C1=CC=C2C=CC=CC2=C1|C10H8
Anthracene||C1=CC=C2C=C3C=CC=CC3=CC2=C1|C14H10
Methanol|methyl alcohol|CO|CH4O
Ethanol|ethyl alcohol, alcohol|CCO|C2H6O
Isopropanol|propan-2-ol, 2-propanol, isopropyl alcohol|CC(C)O|C3H8O
Glycerol|glycerin|OCC(O)CO|C3H8O3
Ethylene glycol|ethane-1,2-diol|OCCO|C2H6O2
Phenol||OC1=CC=CC=C1|C6H6O
Diethyl ether|ether|CCOCC|C4H10O
Tetrahydrofuran|THF|C1CCOC1|C4H8O
Dioxane|1,4-dioxane|C1COCCO1|C4H8O2
Acetone|propan-2-one, propanone|CC(C)=O|C3H6O
Formaldehyde|methanal|C=O|CH2O
Acetaldehyde|ethanal|CC=O|C2H4O
Benzaldehyde||O=CC1=CC=CC=C1|C7H6O
Cyclohexanone||O=C1CCCCC1|C6H10O
Acetophenone||CC(=O)C1=CC=CC=C1|C8H8O
Formic acid|methanoic acid|OC=O|CH2O2
Acetic acid|ethanoic acid, vinegar|CC(=O)O|C2H4O2
Acetic anhydride||CC(=O)OC(C)=O|C4H6O3
Acetyl chloride||CC(=O)Cl|C2H3ClO
Ethyl acetate|EtOAc|CCOC(C)=O|C4H8O2
Benzoic acid||OC(=O)C1=CC=CC=C1|C7H6O2
Salicylic acid|2-hydroxybenzoic acid|OC(=O)C1=CC=CC=C1O|C7H6O3
Oxalic acid||OC(=O)C(=O)O|C2H2O4
Citric acid||OC(=O)CC(O)(CC(=O)O)C(=O)O|C6H8O7
(S)-Lactic acid|L-lactic acid, lactic acid|C[C@H](O)C(=O)O|C3H6O3
Pyruvic acid||CC(=O)C(=O)O|C3H4O3
Oleic acid||CCCCCCCC\\C=C/CCCCCCCC(=O)O|C18H34O2
Stearic acid||CCCCCCCCCCCCCCCCCC(=O)O|C18H36O2
Acetonitrile|MeCN|CC#N|C2H3N
Dimethylformamide|DMF, N,N-dimethylformamide|CN(C)C=O|C3H7NO
Dimethyl sulfoxide|DMSO|CS(C)=O|C2H6OS
Chloromethane|methyl chloride|CCl|CH3Cl
Bromomethane|methyl bromide|CBr|CH3Br
Iodomethane|methyl iodide|CI|CH3I
Bromoethane|ethyl bromide|CCBr|C2H5Br
Dichloromethane|DCM, methylene chloride|ClCCl|CH2Cl2
Chloroform|trichloromethane|ClC(Cl)Cl|CHCl3
Triethylamine|TEA, Et3N|CCN(CC)CC|C6H15N
Aniline||NC1=CC=CC=C1|C6H7N
Nitrobenzene||[O-][N+](=O)C1=CC=CC=C1|C6H5NO2
Pyridine||C1=CC=NC=C1|C5H5N
Pyrrole||C1=CNC=C1|C4H5N
Furan||C1=COC=C1|C4H4O
Thiophene||C1=CSC=C1|C4H4S
Imidazole||C1=CN=CN1|C3H4N2
Indole||C1=CC=C2C(=C1)C=CN2|C8H7N
Urea||NC(N)=O|CH4N2O
Glycine||NCC(=O)O|C2H5NO2
L-Alanine|alanine|C[C@H](N)C(=O)O|C3H7NO2
L-Serine|serine|N[C@@H](CO)C(=O)O|C3H7NO3
L-Cysteine|cysteine|N[C@@H](CS)C(=O)O|C3H7NO2S
L-Valine|valine|CC(C)[C@H](N)C(=O)O|C5H11NO2
L-Leucine|leucine|CC(C)C[C@H](N)C(=O)O|C6H13NO2
L-Proline|proline|OC(=O)[C@@H]1CCCN1|C5H9NO2
L-Phenylalanine|phenylalanine|N[C@@H](CC1=CC=CC=C1)C(=O)O|C9H11NO2
L-Tyrosine|tyrosine|N[C@@H](CC1=CC=C(O)C=C1)C(=O)O|C9H11NO3
L-Tryptophan|tryptophan|N[C@@H](CC1=CNC2=CC=CC=C12)C(=O)O|C11H12N2O2
L-Aspartic acid|aspartic acid|N[C@@H](CC(=O)O)C(=O)O|C4H7NO4
L-Glutamic acid|glutamic acid|N[C@@H](CCC(=O)O)C(=O)O|C5H9NO4
L-Lysine|lysine|NCCCC[C@H](N)C(=O)O|C6H14N2O2
Glucose|D-glucose, beta-D-glucopyranose, dextrose|OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O|C6H12O6
Sucrose|sugar|OC[C@H]1O[C@H](O[C@]2(CO)O[C@H](CO)[C@@H](O)[C@@H]2O)[C@H](O)[C@@H](O)[C@@H]1O|C12H22O11
Adenine||NC1=NC=NC2=C1N=CN2|C5H5N5
Guanine||NC1=NC2=C(N=CN2)C(=O)N1|C5H5N5O
Cytosine||NC1=NC(=O)NC=C1|C4H5N3O
Thymine||CC1=CNC(=O)NC1=O|C5H6N2O2
Uracil||O=C1NC=CC(=O)N1|C4H4N2O2
Aspirin|acetylsalicylic acid|CC(=O)OC1=CC=CC=C1C(=O)O|C9H8O4
Paracetamol|acetaminophen|CC(=O)NC1=CC=C(O)C=C1|C8H9NO2
(S)-Ibuprofen||CC(C)CC1=CC=C(C=C1)[C@H](C)C(=O)O|C13H18O2
(R)-Ibuprofen||CC(C)CC1=CC=C(C=C1)[C@@H](C)C(=O)O|C13H18O2
Penicillin G|benzylpenicillin|CC1(C)S[C@@H]2[C@H](NC(=O)CC3=CC=CC=C3)C(=O)N2[C@H]1C(=O)O|C16H18N2O4S
Caffeine||CN1C=NC2=C1C(=O)N(C)C(=O)N2C|C8H10N4O2
Theobromine||CN1C=NC2=C1C(=O)NC(=O)N2C|C7H8N4O2
Nicotine|(S)-nicotine|CN1CCC[C@H]1C1=CN=CC=C1|C10H14N2
Dopamine||NCCC1=CC(O)=C(O)C=C1|C8H11NO2
Serotonin||NCCC1=CNC2=CC=C(O)C=C12|C10H12N2O
Adrenaline|epinephrine|CNC[C@H](O)C1=CC(O)=C(O)C=C1|C9H13NO3
Vitamin C|ascorbic acid, L-ascorbic acid|OC[C@H](O)[C@H]1OC(=O)C(O)=C1O|C6H8O6
Vanillin||COC1=CC(C=O)=CC=C1O|C8H8O3
Menthol|L-menthol, (-)-menthol|CC(C)[C@@H]1CC[C@@H](C)C[C@H]1O|C10H20O
(R)-Limonene|limonene|CC(=C)[C@@H]1CCC(C)=CC1|C10H16
(S)-Limonene||CC(=C)[C@H]1CCC(C)=CC1|C10H16
Camphor|(R)-camphor|CC1(C)[C@@H]2CC[C@@]1(C)C(=O)C2|C10H16O
Cholesterol||CC(C)CCC[C@@H](C)[C@H]1CC[C@H]2[C@@H]3CC=C4C[C@@H](O)CC[C@]4(C)[C@H]3CC[C@]12C|C27H46O
Testosterone||C[C@]12CC[C@H]3[C@@H](CCC4=CC(=O)CC[C@]34C)[C@@H]1CC[C@@H]2O|C19H28O2
Estradiol|17beta-estradiol|C[C@]12CC[C@H]3[C@@H](CCC4=C3C=CC(O)=C4)[C@@H]1CC[C@@H]2O|C18H24O2
`;

export const COMMON: readonly Common[] = LIST.trim()
  .split("\n")
  .map((line) => {
    const [name, also, smiles, formula] = line.split("|");
    // A comma inside a name, as in 1,4-dioxane, has no space behind it.
    return { name, also: also ? also.split(", ") : [], smiles, formula };
  });

const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** What someone may mean while they type a name: names that start with it before the others. */
export function commonFor(text: string, most = 6): Common[] {
  const own = plain(text);
  if (own.length < 2) return [];
  const rank = (common: Common): number => {
    const names = [common.name, ...common.also].map(plain);
    if (names.includes(own)) return 0;
    if (names.some((name) => name.startsWith(own))) return 1;
    // Also the second word: "acid" isn't what anyone looks for, "ibu" in "(S)-ibuprofen" is.
    if (names.some((name) => name.split(" ").some((word) => word.startsWith(own))))
      return 2;
    return own.length > 3 && names.some((name) => name.includes(own)) ? 3 : 4;
  };
  return COMMON.map((common, n) => ({ common, n, rank: rank(common) }))
    .filter(({ rank: own }) => own < 4)
    .sort((a, b) => a.rank - b.rank || a.n - b.n)
    .slice(0, most)
    .map(({ common }) => common);
}
