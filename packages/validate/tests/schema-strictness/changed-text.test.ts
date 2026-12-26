import { applyEdits, modify, parse, type FormattingOptions, type JSONPath } from 'jsonc-parser';
import { describe, expect, it } from 'vitest';

import { changedText, type Change } from '../../src/schema-strictness/changed-text.js';

/** The changes applied the plain way, one reading of the text each: what the result must be. */
function oneByOne(text: string, changes: Change[], formattingOptions: FormattingOptions): string {
    return changes.reduce(
        (current, change) =>
            applyEdits(current, modify(current, change.path, change.value, { formattingOptions })),
        text,
    );
}

const FOUR: FormattingOptions = { insertSpaces: true, tabSize: 4, eol: '\n' };

const PRETTY = `{
    // what the server answers
    "type": "object",
    "additionalProperties": false,
    "required": ["id"],
    "properties": {
        "id": { "type": "integer" }, /* kept */
        "address": {
            "type": "object",
            "properties": {
                "city": { "type": "string" }
            },
            "unevaluatedProperties": false,
            "additionalProperties": false
        },
        "empty": {},
        "blank": {
        },
        "list": [
            {
                "a": 1,
                "b": 2 // last
            }
        ]
    }
}`;

const CHANGES: Record<string, Change[]> = {
    added: [
        set(['unevaluatedProperties'], false),
        set(['properties', 'id', 'x'], false),
        set(['properties', 'address', 'required'], ['city']),
        set(['properties', 'address', 'properties', 'city', 'required'], ['a', 'b']),
        set(['properties', 'empty', 'required'], ['id']),
        set(['properties', 'blank', 'unevaluatedProperties'], false),
        set(['properties', 'list', 0, 'required'], ['a', 'b']),
    ],
    removed: [
        set(['additionalProperties'], undefined),
        set(['required'], undefined),
        set(['properties', 'address', 'unevaluatedProperties'], undefined),
        set(['properties', 'address', 'additionalProperties'], undefined),
        set(['properties', 'list', 0, 'b'], undefined),
    ],
    first: [set(['type'], undefined), set(['properties', 'address', 'type'], undefined)],
    mixed: [
        set(['required'], ['id', 'address', 'list']),
        set(['unevaluatedProperties'], false),
        set(['additionalProperties'], true),
        set(['properties', 'address', 'additionalProperties'], undefined),
        set(['properties', 'id', 'required'], ['type']),
    ],
    only: [
        set(['properties', 'address', 'properties', 'city', 'type'], undefined),
        set(['properties', 'empty', 'unevaluatedProperties'], false),
    ],
};

function set(path: JSONPath, value: unknown): Change {
    return { path, value };
}

/** The same schema as a person, another editor or another system would have left it. */
const SHAPES: Record<string, [string, FormattingOptions]> = {
    pretty: [PRETTY, FOUR],
    windows: [PRETTY.replaceAll('\n', '\r\n'), { ...FOUR, eol: '\r\n' }],
    tabs: [PRETTY.replaceAll('    ', '\t'), { insertSpaces: false, tabSize: 1, eol: '\n' }],
    narrow: [PRETTY.replaceAll('    ', '  '), { ...FOUR, tabSize: 2 }],
};

const CASES = Object.keys(SHAPES).flatMap((shape) =>
    Object.keys(CHANGES).map((changes) => [shape, changes] as const),
);

describe('changedText', () => {
    it.each(CASES)('writes a %s text with %s keys as one change at a time would', (shape, kind) => {
        const [text, options] = SHAPES[shape] ?? ['', FOUR];
        const changes = CHANGES[kind] ?? [];

        expect(changedText(text, changes, options)).toBe(oneByOne(text, changes, options));
    });

    /** In one line, one change at a time laid out more or less of it by their order. */
    it('lays out a schema written in one line as it edits it', () => {
        const text = JSON.stringify(parse(PRETTY));
        const changes = CHANGES['added'] ?? [];
        const next = changedText(text, changes, FOUR);

        expect(next.split('\n').length).toBeGreaterThan(20);
        expect(parse(next)).toEqual(parse(oneByOne(text, changes, FOUR)));
    });

    it('gives the text back when nothing changes', () => {
        expect(changedText(PRETTY, [], FOUR)).toBe(PRETTY);
        expect(changedText(PRETTY, [set(['missing'], undefined)], FOUR)).toBe(PRETTY);
    });

    it('leaves alone a change whose place is no key of an object of the text', () => {
        const text = '{ "type": "string", "list": [1] }';
        const changes = [
            set(['type', 'x'], false),
            set(['list', 0], 2),
            set(['missing', 'x'], 1),
            set([0], 1),
        ];

        expect(changedText(text, changes, FOUR)).toBe(text);
    });

    it('gives back a text with nothing to parse', () => {
        expect(changedText('', [set(['type'], 'string')], FOUR)).toBe('');
    });

    it('lays out once a line that a new value and a new key both touch', () => {
        const changes = [set(['a'], 3), set(['c'], 4)];

        expect(changedText('{ "a": 1, "b": 2 }', changes, FOUR)).toBe(
            '{\n    "a": 3,\n    "b": 2,\n    "c": 4\n}',
        );
    });

    it('drops the changes inside a value that another one replaces', () => {
        const next = changedText(
            '{ "unevaluatedProperties": { "properties": { "a": {} } }, "b": 1 }',
            [
                set(['unevaluatedProperties'], false),
                set(['unevaluatedProperties', 'unevaluatedProperties'], false),
            ],
            FOUR,
        );

        expect(parse(next)).toEqual({ unevaluatedProperties: false, b: 1 });
    });
});
