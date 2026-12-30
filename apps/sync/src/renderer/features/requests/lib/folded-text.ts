/** As it is compared: neither the case nor the accents of a text keep it from being found. */
export function foldedText(text: string): string {
    return text
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLowerCase();
}
