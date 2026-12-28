/** A head a careless server wrote, as the parser can read it, and its headers as they came. */
export type MendedHead = {
    head: Buffer;
    /** `name, value, …`, unfolded and without the blanks around each: nothing dropped. */
    received: Buffer[];
};

/** A header line split at its colon; a line without one has no name. */
type Line = { line: string; name?: string; value?: string };

/** The control characters a parser refuses in a value; a NUL stays refused. */
// eslint-disable-next-line no-control-regex -- they are what is looked for.
const CONTROLS = /[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]/g;

/** A line that goes on with the header before it (RFC 9112 §5.2). */
const FOLDED = /^[ \t]+/;

/** The blanks HTTP means: `trim` would take bytes above ASCII too. */
const AROUND = /^[ \t]+|[ \t]+$/g;

const AFTER = /[ \t]+$/;

function unfolded(lines: readonly string[]): string[] {
    const whole: string[] = [];

    for (const line of lines) {
        const last = whole.pop();

        if (last === undefined || !FOLDED.test(line)) {
            whole.push(...(last === undefined ? [line] : [last, line]));
        } else {
            whole.push(`${last.replace(AFTER, '')} ${line.replace(FOLDED, '')}`);
        }
    }

    return whole;
}

function splitLine(line: string): Line {
    const colon = line.indexOf(':');

    if (colon === -1) {
        return { line };
    }

    const name = line.slice(0, colon).replace(AFTER, '');
    const value = line.slice(colon + 1);

    return { line: `${name}:${value.replace(CONTROLS, ' ')}`, name, value };
}

function isNamed({ name }: Line, wanted: string): boolean {
    return name?.toLowerCase() === wanted;
}

/**
 * The lines that frame the body as the parser accepts them: the chunks win over a length
 * (RFC 9112 §6.3), and a length said again is said once. Two that differ both stay.
 */
function framed(lines: readonly Line[]): Line[] {
    const chunked = lines.some(
        (line) => isNamed(line, 'transfer-encoding') && /chunked[ \t]*$/i.test(line.value ?? ''),
    );
    const lengths = new Set<string>();

    return lines.filter((line) => {
        if (!isNamed(line, 'content-length')) {
            return true;
        }

        const length = (line.value ?? '').replace(AROUND, '');
        const said = lengths.has(length);

        lengths.add(length);

        return !chunked && !said;
    });
}

function receivedOf({ name, value }: Line): Buffer[] {
    if (name === undefined || value === undefined) {
        return [];
    }

    return [Buffer.from(name, 'latin1'), Buffer.from(value.replace(AROUND, ''), 'latin1')];
}

/**
 * Nothing for a head the parser reads as it is. Otherwise what Postman and curl forgive is set
 * right: lines ending in a bare LF, a folded header, a blank before the colon, a control
 * character in a value and a body framed twice. One char per byte, so no byte changes.
 */
export function mendHead(head: Buffer): MendedHead | undefined {
    const written = head.toString('latin1');
    // The last two are the blank line that closes the head and what follows it: both empty.
    const [status = '', ...rest] = written.split('\n').map((line) => line.replace(/\r$/, ''));
    const lines = unfolded(rest.slice(0, -2)).map(splitLine);
    const kept = framed(lines).map(({ line }) => line);
    const mended = [status, ...kept, '', ''].join('\r\n');

    return mended === written
        ? undefined
        : { head: Buffer.from(mended, 'latin1'), received: lines.flatMap(receivedOf) };
}
