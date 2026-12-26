/**
 * The value a JSON text says, or undefined when a document could not say it exactly: no JSON reads
 * the text, as one with a `{{var}}` in it; it holds a number with more digits than a value keeps, as
 * an id of 64 bits; or a key called `__proto__`, which the readers of a document drop.
 */
export function exactJsonOf(text: string): unknown {
    const lost: string[] = [];

    function check(key: string, value: unknown, context?: { source?: string }): unknown {
        if (key === '__proto__' || !keepsDigits(value, context?.source)) {
            lost.push(key);
        }

        return value;
    }

    try {
        const value: unknown = JSON.parse(text, check);

        return lost.length === 0 ? value : undefined;
    } catch {
        return undefined;
    }
}

/** Whether a value is the number its text wrote; anything that is no number is what it says. */
function keepsDigits(value: unknown, source: string | undefined): boolean {
    return (
        typeof value !== 'number' ||
        source === undefined ||
        decimalOf(source) === decimalOf(String(value))
    );
}

const NUMBER = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/iu;

/** A number as its digits and its exponent, so `1.0`, `1` and `10e-1` read alike. */
function decimalOf(written: string): string {
    const [, sign = '', whole = '', fraction = '', exponent = '0'] = NUMBER.exec(written) ?? [];
    const digits = `${whole}${fraction}`;
    const significant = digits.replace(/0+$/u, '');
    const power = Number(exponent) - fraction.length + digits.length - significant.length;

    return significant === '' ? '0' : `${sign}${significant.replace(/^0+/u, '')}e${String(power)}`;
}
