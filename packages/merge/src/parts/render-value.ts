import type { PartLine } from './file-part.js';

type Entries = Record<string, unknown>;

/** How the two halves of a row are joined, by the key that holds the list. */
const SEPARATORS = new Map([
    ['headers', ': '],
    ['variables', ': '],
]);

/** The keys of a row already said by its first line. */
const SAID_BY_THE_ROW = new Set(['key', 'name', 'value', 'enabled', 'secret']);

export function isEntries(value: unknown): value is Entries {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A value said on one line: a text as it is, anything else as JSON spells it. */
function asText(value: unknown): string {
    return typeof value === 'string' ? value : JSON.stringify(value);
}

function isRow(value: Entries): boolean {
    const named = typeof value['key'] === 'string' || typeof value['name'] === 'string';

    return named && ('value' in value || 'secret' in value);
}

/** The lines of a text as it reads: the break that closes a block of YAML is no line. */
export function textLines(text: string): PartLine[] {
    const trimmed = text.endsWith('\n') ? text.slice(0, -1) : text;

    return trimmed.split('\n').map((line) => ({ text: line }));
}

function indented(lines: PartLine[], first = '  '): PartLine[] {
    return lines.map((line, at) => ({ ...line, text: `${at === 0 ? first : '  '}${line.text}` }));
}

/** One entry of a map: on the line of its key when it fits there, under it when it does not. */
function renderEntry([key, value]: [string, unknown]): PartLine[] {
    const lines = renderValue(value, key);
    const inline =
        !isEntries(value) && !Array.isArray(value) && lines.length === 1 ? lines[0] : undefined;

    return inline === undefined
        ? [{ text: `${key}:` }, ...indented(lines)]
        : [{ text: `${key}: ${inline.text}` }];
}

/** A header, a param, a field or a variable; a switched off one reads as commented out. */
function renderRow(row: Entries, holder: string): PartLine[] {
    const label = `${row['enabled'] === false ? '# ' : ''}${asText(row['key'] ?? row['name'])}`;
    const separator = SEPARATORS.get(holder) ?? '=';
    const line: PartLine =
        row['secret'] === true
            ? { text: label, secret: true }
            : { text: `${label}${separator}${asText(row['value'] ?? '')}` };
    const rest = Object.entries(row).filter(([key]) => !SAID_BY_THE_ROW.has(key));

    return [line, ...indented(rest.flatMap(renderEntry))];
}

function renderItem(item: unknown, holder: string): PartLine[] {
    if (isEntries(item) && isRow(item)) {
        return renderRow(item, holder);
    }

    return indented(renderValue(item, holder), '- ');
}

/** A value of a file as lines a person reads. `holder` is the key the value hangs from. */
export function renderValue(value: unknown, holder: string): PartLine[] {
    if (typeof value === 'string') {
        return textLines(value);
    }

    if (value === null || value === undefined) {
        return [];
    }

    if (Array.isArray(value)) {
        return value.flatMap((item) => renderItem(item, holder));
    }

    return isEntries(value)
        ? Object.entries(value).flatMap(renderEntry)
        : [{ text: asText(value) }];
}
