import { describe, expect, it } from 'vitest';

import { answerVerdict } from '../../../../../../src/renderer/features/requests/lib/compare/answer-verdict.js';
import { httpResponseWith, textBody } from '../../../../../unit-dom/support/http-response.js';

const SCHEMA = '{"properties": {"id": {"type": "string"}}}';

function answer(body: string, status = 200) {
    return httpResponseWith({ body: textBody(body), status });
}

describe('an answer against the schema it answers to (answerVerdict)', () => {
    it('hands the schema and the rules the answer breaks', () => {
        expect(answerVerdict(SCHEMA, answer('{"id":1}'))).toEqual({
            issues: [expect.objectContaining({ path: '/id', schemaPath: '/properties/id/type' })],
            judged: '{"id":1}',
            text: SCHEMA,
            unapplied: false,
        });
    });

    it('breaks nothing under a schema it keeps, or one that cannot be read', () => {
        expect(answerVerdict(SCHEMA, answer('{"id":"a"}'))?.issues).toEqual([]);
        expect(answerVerdict('{"type":', answer('{"id":1}'))?.issues).toEqual([]);
    });

    it('judges no text of a declared type its schema cannot read', () => {
        const xml = answer('<a/>');

        expect(answerVerdict('{"enum":["b"]}', xml, 'application/xml')?.issues).toHaveLength(1);
        expect(answerVerdict('{"type":"object"}', xml, 'application/xml')).toMatchObject({
            issues: [],
            unapplied: true,
        });
        expect(answerVerdict('{"type":"object"}', xml, 'application/json')?.issues).toHaveLength(1);
        expect(answerVerdict('{"type":"string"}', xml, 'application/xml')).toMatchObject({
            issues: [],
            unapplied: false,
        });
    });

    it('judges no body that did not arrive whole', () => {
        const response = httpResponseWith({ body: textBody('{}'), incomplete: true });

        expect(answerVerdict('{"type":"array"}', response)).toBeUndefined();
    });

    it('answers nothing without a schema', () => {
        expect(answerVerdict(undefined, answer('{}'))).toBeUndefined();
        expect(answerVerdict('  ', answer('{}'))).toBeUndefined();
    });
});
