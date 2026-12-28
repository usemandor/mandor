/** A `\p{…}` or `\P{…}`, any other escape, and the brackets that open and close a class. */
const PIECE = /\\[pP]\{[^}]*\}|\\[^]|\[|\]/g;

/**
 * The characters a Unicode class is drawn from: the first pool that has any of it answers, so
 * `\p{L}` draws plain letters and `\p{Script=Greek}`
 * the Greek ones.
 */
const POOLS = [
    'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',
    ' !"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~',
    'áéíóúñüçÁÉÑαβγδεΑΒΓабвгдАБВ中文字日本한글אבגדابتثकखगघกขคงぁあいアイウ' +
        '٠١٢٣€£¥©®°±×÷—–‘’“”…·¡¿«»\u00a0\u0300\u0301\u0903ǅǈʰʱⅠⅡⅢ½¼‿⁀\u2028\u2029',
];

/**
 * The pattern with each Unicode class written as the characters it is drawn from, which is all
 * `randexp` reads; none when a class has no character to give. A property that does not exist
 * throws, as the pattern itself would.
 */
export function spelledClasses(pattern: string): string | undefined {
    const classes: string[] = [];
    let inClass = false;

    const spelled = pattern.replace(PIECE, (piece) => {
        if (piece === '[' || piece === ']') {
            inClass = piece === '[';

            return piece;
        }

        if (piece.length < 3) {
            return piece;
        }

        const members = membersOf(piece);

        classes.push(members);

        return inClass ? members : `[${members}]`;
    });

    return classes.includes('') ? undefined : spelled;
}

/** The characters of one class, escaped to stand inside brackets. */
function membersOf(piece: string): string {
    const belongs = new RegExp(piece, 'u');
    const found = POOLS.map((pool) => Array.from(pool).filter((each) => belongs.test(each))).find(
        (members) => members.length > 0,
    );

    return (found ?? []).join('').replace(/[\\\]^-]/g, '\\$&');
}
