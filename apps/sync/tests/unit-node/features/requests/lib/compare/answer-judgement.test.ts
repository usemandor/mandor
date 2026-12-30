import { loadSchemaChecker } from '@mandor/validate';
import { beforeAll, describe, expect, it } from 'vitest';

import { answerJudgement } from '../../../../../../src/renderer/features/requests/lib/compare/answer-judgement.js';
import { httpResponseWith, textBody } from '../../../../../unit-dom/support/http-response.js';

const RESPONSE = httpResponseWith({ body: textBody('{"id":1}'), status: 200 });

function judged(schema: string, contentType = 'application/json', whole = true) {
    const example = { body: '', contentType, name: 'OK', schema, status: '200' };

    return answerJudgement(example, { text: schema, unchecked: [], whole }, RESPONSE);
}

describe('an answer against an example it competes for (answerJudgement)', () => {
    beforeAll(loadSchemaChecker);

    it('keeps one with no shape or whose schema it meets, and counts what one breaks', () => {
        expect(judged('')).toBe('kept');
        expect(judged('{"type":"object"}')).toBe('kept');
        expect(judged('{"required":["a","b"]}')).toBe(2);
    });

    it('leaves unchecked what could not be proven', () => {
        expect(judged('{"type":')).toBe('unchecked');
        expect(judged('{"type":"object"}', 'application/json', false)).toBe('unchecked');
        expect(judged('{"properties":{"x":{"pattern":"^(a|aa){1,40}$"}}}')).toBe('unchecked');
    });
});
