import { describe, expect, it } from 'vitest';

import { validateTemplateText } from '../../src/validate-template/validate-template.js';

const SCHEMA = '{"type": "object", "required": ["id"], "properties": {"id": {"type": "number"}}}';

const DRAFT = 'https://json-schema.org/draft/2020-12/schema';
const BRANCH = {
    properties: { name: { type: 'string' }, id: { type: 'string', format: 'uuid' } },
};

/** An object closed the way the switch closes it, over the branch that names its keys. */
function closedOver(schema: Record<string, unknown>): string {
    return JSON.stringify({ $schema: DRAFT, ...schema, unevaluatedProperties: false });
}

const CLOSED_OVER_BRANCH: [string, string][] = [
    ['$ref', closedOver({ $defs: { branch: BRANCH }, $ref: '#/$defs/branch' })],
    ['allOf', closedOver({ allOf: [BRANCH] })],
];

describe('validateTemplateText', () => {
    it('answers nothing while there is no schema to check against', () => {
        expect(validateTemplateText('', '{"id": 1}')).toEqual([]);
        expect(validateTemplateText('   ', '{"id": 1}')).toEqual([]);
    });

    it('answers nothing for a body the parser cannot read', () => {
        expect(validateTemplateText(SCHEMA, '{"id": }')).toEqual([]);
    });

    /** A bare template is a value the parser reads once masked, and still a template. */
    it('reads a bare template as the value it stands for, and checks the rest', () => {
        expect(validateTemplateText(SCHEMA, '{"id": {{pedidoId}}}')).toEqual([]);
        expect(validateTemplateText(SCHEMA, '{"other": {{pedidoId}}}')).toEqual([
            expect.objectContaining({ keyword: 'required' }),
        ]);
        expect(validateTemplateText(SCHEMA, '{"id": "{{pedidoId}}"}')).toEqual([]);
    });

    /** A template stands for a value, never for a key: a key nobody allowed is refused still. */
    it('refuses a key the schema does not allow even when its value is a template', () => {
        const closed =
            '{"type": "object", "properties": {"id": {"type": "number"}}, "additionalProperties": false}';
        const refused = [expect.objectContaining({ keyword: 'additionalProperties' })];

        expect(validateTemplateText(closed, '{"other": "{{x}}"}')).toEqual(refused);
        expect(validateTemplateText(closed, '{"other": {{x}}}')).toEqual(refused);
    });

    /** A key the branch names is allowed: what its template stands for is the send's to judge. */
    it.each(CLOSED_OVER_BRANCH)(
        'lets a template stand under a key a %s branch names in a closed object',
        (_name, closed) => {
            expect(validateTemplateText(closed, '{"name": {{who}}}')).toEqual([]);
            expect(validateTemplateText(closed, '{"id": "{{uuid}}"}')).toEqual([]);
            expect(validateTemplateText(closed, '{"other": {{x}}}')).toEqual([
                expect.objectContaining({ path: '/other', keyword: 'unevaluatedProperties' }),
            ]);
        },
    );

    it('locates every refusal, with the range it occupies in the text', () => {
        const issues = validateTemplateText(SCHEMA, '{"id": "uno"}');

        expect(issues).toEqual([
            expect.objectContaining({ path: '/id', message: 'must be number', from: 7, to: 12 }),
        ]);
    });

    it('reads a body that carries comments', () => {
        expect(validateTemplateText(SCHEMA, '{ /* nota */ "id": 1 }')).toEqual([]);
    });

    it('lets a template stand for whatever the schema asks for', () => {
        expect(validateTemplateText(SCHEMA, '{"id": "{{pedidoId}}"}')).toEqual([]);
    });

    it('refuses a body that misses a required key', () => {
        const issues = validateTemplateText(SCHEMA, '{}');

        expect(issues).toEqual([
            expect.objectContaining({
                path: '',
                keyword: 'required',
                schemaPath: '/required/0',
                from: 0,
                to: 2,
            }),
        ]);
    });

    it('answers nothing while the schema cannot be read', () => {
        expect(validateTemplateText('{"type": 5}', '{}')).toEqual([]);
    });

    it('underlines the value of a key that holds a slash', () => {
        const text = '{"a/b": "x"}';

        expect(validateTemplateText('{"properties": {"a/b": {"type": "number"}}}', text)).toEqual([
            expect.objectContaining({ from: 8, to: 11 }),
        ]);
    });

    /** The parser keeps the last of a key written twice, and that is the value refused. */
    it('underlines the last of a key written twice', () => {
        const text = '{"a": 1, "a": "x"}';

        expect(validateTemplateText('{"properties": {"a": {"type": "number"}}}', text)).toEqual([
            expect.objectContaining({ from: 14, to: 17 }),
        ]);
    });
});

describe('a payload nested past what a document is read at', () => {
    const lists =
        '{"$defs": {"a": {"type": "array", "items": {"$ref": "#/$defs/a"}}}, "$ref": "#/$defs/a"}';

    it.each([101, 20_000])('is not judged at %i levels, and nothing is thrown', (depth) => {
        expect(validateTemplateText(lists, `${'['.repeat(depth)}1${']'.repeat(depth)}`)).toEqual(
            [],
        );
    });
});

describe('a schema the checker fails on', () => {
    it('marks nothing, since nothing was seen', () => {
        const loop = JSON.stringify({
            $ref: 'https://example.com/dir/a',
            $defs: {
                a: { $id: 'https://example.com/dir/a', $ref: 'b' },
                b: { $id: 'https://example.com/dir/b', $ref: 'a' },
            },
        });

        expect(validateTemplateText(loop, '{}')).toEqual([]);
    });
});
