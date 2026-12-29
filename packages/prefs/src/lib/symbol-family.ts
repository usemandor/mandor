/** What the names of the fonts of symbols say: their letters draw signs, so a name cannot be read. */
const SYMBOL_NAMES = [
    /dingbats/i,
    /webdings|wingdings/i,
    /symbol/i,
    /\bicons?\b|awesome|mdl2|assets/i,
    /^(marlett|mt extra|ms outlook|ms reference specialty)$/i,
];

/** Whether a family draws signs instead of letters, told by its name: nothing else says it. */
export function isSymbolFamily(family: string): boolean {
    return SYMBOL_NAMES.some((pattern) => pattern.test(family));
}
