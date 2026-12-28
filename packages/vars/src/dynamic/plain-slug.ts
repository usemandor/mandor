/**
 * A name as an email or a host takes it: lower case, no accents, hyphens for spaces. The letters
 * Unicode does not split into a plain one and a mark are written out by hand.
 */
export function plainSlug(text: string): string {
    return text
        .normalize('NFD')
        .replaceAll(/\p{Mark}/gu, '')
        .toLowerCase()
        .replaceAll('ø', 'o')
        .replaceAll('æ', 'ae')
        .replaceAll('ß', 'ss')
        .replaceAll(' ', '-')
        .replaceAll(/[^a-z0-9-]/gu, '');
}
