import { laidOutJson, nestsTooDeep } from '@mandor/validate';

/** `{` and `}` alone, with what they hold written between them, one member a line or more. */
function isLaidOut(lines: readonly string[]): boolean {
    return lines.length > 2 && lines[0]?.trim() === '{' && lines.at(-1)?.trim() === '}';
}

function laidOut(text: string, tabSize: number): string {
    const written = text.replace(/\r\n?/g, '\n').trim();

    if (isLaidOut(written.split('\n')) || nestsTooDeep(written)) {
        return written;
    }

    return laidOutJson(written, { size: tabSize, withTabs: false });
}

function indentOf(line: string): number {
    return line.length - line.trimStart().length;
}

function withoutCommonIndent(lines: readonly string[]): string[] {
    const indents = lines.filter((line) => line.trim() !== '').map(indentOf);
    const common = indents.reduce((least, indent) => Math.min(least, indent), Infinity);

    return lines.map((line) => line.slice(Number.isFinite(common) ? common : 0));
}

/**
 * What a schema says between its outer braces, a line each, flush left. A schema that is no
 * object, such as `true`, is shown as it is.
 */
export function lentLines(schema: string, tabSize: number): string[] {
    const written = laidOut(schema, tabSize).replaceAll('\t', ' '.repeat(tabSize));
    const lines = written.split('\n');

    if (written === '' || written === '{}') {
        return [];
    }

    return isLaidOut(lines) ? withoutCommonIndent(lines.slice(1, -1)) : lines;
}
