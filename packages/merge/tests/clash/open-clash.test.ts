import { describe, expect, it, vi } from 'vitest';

import type { ClashPart, ClashRow } from '../../src/clash/clash-reading.js';
import { clashText } from '../../src/clash/clash-text.js';
import { questionsOf } from '../../src/clash/questions-of.js';
import { openClash } from '../../src/clash/read-clash.js';
import type { Picks } from '../../src/clash/text-with.js';
import type { FileInput } from '../../src/file/merge-file.js';
import { readParts } from '../../src/parts/read-parts.js';
import type * as TextChunks from '../../src/text/text-chunks.js';
import type { Pick } from '../../src/text/compose-text.js';
import { textChunks } from '../../src/text/text-chunks.js';
import type * as ParseYaml from '../../src/yaml/parse-yaml.js';
import { parseYaml } from '../../src/yaml/parse-yaml.js';

vi.mock('../../src/yaml/parse-yaml.js', async (importActual) => {
    const actual = await importActual<typeof ParseYaml>();

    return { parseYaml: vi.fn(actual.parseYaml) };
});

vi.mock('../../src/text/text-chunks.js', async (importActual) => {
    const actual = await importActual<typeof TextChunks>();

    return { ...actual, textChunks: vi.fn(actual.textChunks) };
});

const ITEM = 'workspaces/w/collections/c/login.yaml';
const DOCUMENT = 'workspaces/w/docs/guia.md';

/** The three texts of a file, each side writing its own word in the places it changed. */
function three(path: string, textOf: (value: string) => string): FileInput {
    return { path, base: textOf('was'), ours: textOf('mine'), theirs: textOf('other') };
}

/** `count` headers that both sides wrote their own way. */
function headersFile(count: number): FileInput {
    return three(ITEM, (value) =>
        [
            'name: many',
            'method: GET',
            'headers:',
            ...Array.from(
                { length: count },
                (_, at) => `  - key: h${String(at)}\n    value: ${value}`,
            ),
            '',
        ].join('\n'),
    );
}

/** A long text with `count` places both sides wrote their own way. */
function longText(count: number, value: string): string[] {
    return Array.from({ length: count * 4 }, (_, at) =>
        at % 4 === 1 ? `line ${String(at)} ${value}` : `line ${String(at)}`,
    );
}

function bodyFile(count: number): FileInput {
    return three(ITEM, (value) =>
        [
            'name: long',
            'method: POST',
            'body:',
            '  type: text',
            '  content: |',
            ...longText(count, value).map((line) => `    ${line}`),
            '',
        ].join('\n'),
    );
}

function documentFile(count: number): FileInput {
    return three(DOCUMENT, (value) => longText(count, value).join('\n'));
}

/** How many times a file is parsed and a text merged to open it. */
function costOfOpening(input: FileInput): number[] {
    vi.clearAllMocks();
    openClash(input);

    return [vi.mocked(parseYaml).mock.calls.length, vi.mocked(textChunks).mock.calls.length];
}

describe('what a file in conflict costs to read', () => {
    it.each([
        ['headers', headersFile],
        ['places of a body', bodyFile],
        ['places of a document', documentFile],
    ])('is the same with 40 %s to answer as with 2', (_what, file) => {
        expect(costOfOpening(file(40))).toEqual(costOfOpening(file(2)));
    });

    it.each([
        ['headers', headersFile],
        ['places of a body', bodyFile],
        ['places of a document', documentFile],
    ])('reads nothing again to answer one of the %s', (_what, file) => {
        const opened = openClash(file(5));
        const id = opened?.units[2]?.id ?? '';

        vi.clearAllMocks();

        const result = opened?.resultOf({ [id]: 'theirs' });

        expect(vi.mocked(textChunks)).not.toHaveBeenCalled();
        expect(vi.mocked(parseYaml)).not.toHaveBeenCalled();
        expect(JSON.stringify(result)).toContain('other');
    });

    it('counts the questions without reading the file by parts', () => {
        vi.clearAllMocks();

        const asked = questionsOf(headersFile(40));

        expect(asked).toHaveLength(40);
        // The three sides of the one merge, and nothing read for a person.
        expect(vi.mocked(parseYaml)).toHaveBeenCalledTimes(3);
    });
});

/** The same numbers on every run, so a case that fails is the same case tomorrow. */
function dice(seed: number): (faces: number) => number {
    let state = seed;

    return (faces) => {
        state = (state * 48_271) % 2_147_483_647;

        return state % faces;
    };
}

function rows(roll: (faces: number) => number, from: readonly string[]): string[] {
    return from.flatMap((row) => {
        const change = roll(8);

        if (change === 0) {
            return [];
        }

        const added = change === 1 ? [`X-${String(roll(3))}=${String(roll(3))}`] : [];
        const [key] = row.split('=');

        return [change < 5 ? `${key ?? ''}=${String(roll(4))}` : row, ...added];
    });
}

function itemText(roll: (faces: number) => number, headers: string[], lines: string[]): string {
    return [
        'name: r',
        `method: ${['GET', 'PUT', 'POST'][roll(3)] ?? 'GET'}`,
        `url: /u${String(roll(3))}`,
        'headers:',
        ...headers.map((row) => {
            const [key, value] = row.split('=');

            return `  - key: ${key ?? ''}\n    value: "${value ?? ''}"`;
        }),
        'body:',
        '  type: text',
        '  content: |',
        ...lines.map((line) => `    ${line}`),
        `timeout: ${String(roll(3))}`,
        '',
    ].join('\n');
}

function randomFile(seed: number): FileInput {
    const roll = dice(seed);
    const headers = ['Accept=1', 'Accept=2', 'Host=1', 'X-A=1', 'X-B=1'];
    const lines = ['{', ' "a": 1,', ' "b": 2,', '}', ' "c": 3,', '}', 'end'];
    const other = (): string =>
        itemText(
            roll,
            rows(roll, headers),
            lines.map((line) => (roll(3) === 0 ? `${line}${String(roll(3))}` : line)),
        );

    return { path: ITEM, base: itemText(dice(1), headers, lines), ours: other(), theirs: other() };
}

/** What a block leaves with the pick its places were given. */
function leftByRow(row: ClashRow, picks: Picks): string[] {
    if ('line' in row) {
        return [row.line.text];
    }

    const sides: Record<Pick, typeof row.ours> = {
        ours: row.ours,
        theirs: row.theirs,
        both: [...row.ours, ...row.theirs],
    };

    return sides[picks[row.units[0] ?? ''] ?? 'ours'].map((line) => line.text);
}

/** One of the picks each block offers, given to all its places. */
function anyPicks(parts: readonly ClashPart[], roll: (faces: number) => number): Picks {
    const rows = parts.flatMap((part) => part.rows).filter((row) => 'units' in row);

    return Object.fromEntries(
        rows.flatMap((row) => {
            const offered: Pick[] = row.canBoth ? ['ours', 'theirs', 'both'] : ['ours', 'theirs'];
            const pick = offered[roll(offered.length)] ?? 'ours';

            return row.units.map((id) => [id, pick]);
        }),
    );
}

/** The blocks of each part against the file those picks write, and the result against it too. */
function expectShownAsWritten(seed: number): void {
    const input = randomFile(seed);
    const opened = openClash(input);
    const parts = opened?.parts ?? [];
    const picks = anyPicks(parts, dice(seed * 7));
    const written = readParts(input.path, clashText(input, picks));
    const context = `seed ${String(seed)}`;

    for (const part of parts) {
        const lines = written.find((each) => each.name === part.name)?.lines ?? [];

        expect(
            part.rows.flatMap((row) => leftByRow(row, picks)),
            context,
        ).toEqual(lines.map((line) => line.text));
    }

    for (const part of opened?.resultOf(picks) ?? []) {
        expect(written, context).toContainEqual(part);
    }
}

describe('with any answers', () => {
    it('the blocks leave what is written', () => {
        for (let seed = 2; seed < 250; seed += 1) {
            expectShownAsWritten(seed);
        }
    });
});
