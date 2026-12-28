/** A number with more digits than a double keeps, held as it is written. */
export class ExactNumber {
    readonly literal: string;

    constructor(literal: string) {
        this.literal = literal;
    }

    toString(): string {
        return this.literal;
    }

    /** For a plain writer, which has no other way to say the digits than as a text. */
    toJSON(): string {
        return this.literal;
    }
}

const NUMBER = /^([+-]?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/iu;

/** A number as JSON writes one. */
const JSON_NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[+-]?\d+)?$/iu;

/** A number as its digits and its exponent, so `1.0`, `1` and `10e-1` read alike. */
function decimalOf(written: string): string {
    const [, sign = '', whole = '', fraction = '', exponent = '0'] = NUMBER.exec(written) ?? [];
    const digits = `${whole}${fraction}`;
    const significant = digits.replace(/0+$/u, '');
    const power = Number(exponent) - fraction.length + digits.length - significant.length;

    return significant === ''
        ? '0'
        : `${sign.replace('+', '')}${significant.replace(/^0+/u, '')}e${String(power)}`;
}

/** Whether a double keeps every digit of a number; what is not written as one has none to lose. */
export function isExactNumber(literal: string): boolean {
    return !NUMBER.test(literal) || decimalOf(literal) === decimalOf(String(Number(literal)));
}

/** The number a text writes when it is one a document can say and a double cannot hold. */
export function longNumberOf(text: string): ExactNumber | undefined {
    return JSON_NUMBER.test(text) && !isExactNumber(text) ? new ExactNumber(text) : undefined;
}
