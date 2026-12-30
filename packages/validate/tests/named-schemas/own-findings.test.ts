import { beforeAll, describe, expect, it } from 'vitest';

import { ownJudge, unusableModels } from '../../src/named-schemas/own-findings.js';
import { loadSchemaChecker } from '../../src/schema-checker/schema-checker.js';

const DRAFT_04 = 'http://json-schema.org/draft-04/schema#';
const DRAFT_07 = 'http://json-schema.org/draft-07/schema#';

beforeAll(async () => {
    await loadSchemaChecker();
});

function call(name: string): object {
    return { $ref: name };
}

function modelsOf(schemas: Record<string, unknown>): Map<string, string> {
    return new Map(Object.entries(schemas).map(([name, each]) => [name, JSON.stringify(each)]));
}

/** What each model of a workspace answers for when all of them are written. */
function judged(schemas: Record<string, unknown>) {
    const models = modelsOf(schemas);
    const written = [...models].map(([name, text]) => ({ name, text }));
    const findings = written.map(ownJudge(models));

    return new Map(written.map(({ name }, at) => [name, findings[at]]));
}

/** What one schema that is no model answers for. */
function judgedAlone(text: string, schemas: Record<string, unknown> = {}) {
    return ownJudge(modelsOf(schemas))({ text });
}

const FINE = { error: undefined, unchecked: [] };

const WRONG = { name: 'Error', why: 'broken' };

describe('what a schema written answers for', () => {
    it('is its own text alone: one bad model that many call is one error', () => {
        const callers = Object.fromEntries(
            Array.from({ length: 120 }, (_, at) => [`C${String(at)}`, call('Error')]),
        );
        const findings = judged({ Error: { type: 'objeto' }, ...callers });
        const wrong = [...findings.values()].filter((each) => each?.error !== undefined);

        expect(wrong).toHaveLength(1);
        expect(findings.get('Error')?.error).toContain('#/type');
        expect(findings.get('C119')).toEqual({ error: undefined, unchecked: [WRONG] });
    });

    it('tells a name no model has to the one that writes it, however many call that one', () => {
        const chain = Object.fromEntries(
            Array.from({ length: 120 }, (_, at) => [`M${String(at)}`, call(`M${String(at + 1)}`)]),
        );
        const findings = judged(chain);
        const told = [...findings.values()].filter((each) => each?.unchecked.length !== 0);

        expect(told).toEqual([{ error: undefined, unchecked: [{ name: 'M120', why: 'missing' }] }]);
    });

    it('says where it is wrong by the path it wrote', () => {
        const schema = {
            properties: { id: { type: 'nope' }, rest: call('Other') },
            allOf: [call('Other')],
        };
        const found = judgedAlone(JSON.stringify(schema), { Other: { type: 'object' } });

        expect(found.error).toContain('#/properties/id/type');
        expect(found.error).not.toContain('$defs');
    });

    it('says a loop of models in the ones that make it, not in who calls them', () => {
        const findings = judged({
            A: { allOf: [call('B')] },
            B: { anyOf: [{ type: 'string' }, call('A')] },
            Caller: call('A'),
        });
        const endless = expect.stringContaining('refers to itself') as string;

        expect(findings.get('A')).toEqual({ error: endless, unchecked: [] });
        expect(findings.get('B')).toEqual({ error: endless, unchecked: [] });
        expect(findings.get('Caller')).toEqual(FINE);
    });

    it('follows a loop through the definitions of the schema itself', () => {
        const findings = judged({
            A: { $ref: '#/$defs/next', $defs: { next: call('B') } },
            B: call('A'),
        });

        expect(findings.get('A')?.error).toContain('refers to itself');
        expect(findings.get('B')?.error).toContain('refers to itself');
    });

    it('takes models that call each other a property down as the tree they are', () => {
        const findings = judged({
            Node: { properties: { next: call('Leaf') } },
            Leaf: { properties: { next: call('Node') } },
        });

        expect([...findings.values()]).toEqual([FINE, FINE]);
    });

    it('says why a model it calls cannot be judged by', () => {
        const models = modelsOf({ Old: { $schema: DRAFT_07 }, Yes: true });

        models.set('Blank', '');

        const text = JSON.stringify({
            $schema: 'https://json-schema.org/draft/2020-12/schema',
            allOf: [call('Blank'), call('Old'), call('Yes'), call('Nobody')],
        });

        expect(ownJudge(models)({ text }).unchecked).toEqual([
            { name: 'Blank', why: 'unreadable' },
            { name: 'Old', why: 'draft', written: 'draft-07', judged: '2020-12' },
            { name: 'Nobody', why: 'missing' },
        ]);
    });

    it.each([
        ['a model it calls', { Old: { $schema: DRAFT_04 } }],
        [
            'one further down',
            { Old: { allOf: [call('Nobody'), call('Older')] }, Older: { $schema: DRAFT_04 } },
        ],
    ])('is judged by the draft of %s when it says none', (_, models) => {
        const schema = { minimum: 0, exclusiveMinimum: true, allOf: [call('Old')] };
        const text = JSON.stringify(schema);

        expect(judgedAlone(text, models)).toEqual(FINE);
    });

    it('finds nothing in a model that calls none, known to the workspace or not', () => {
        expect(ownJudge(new Map())({ text: '{}', name: 'Gone' })).toEqual(FINE);
    });

    it('says why a text half written is none', () => {
        expect(judgedAlone('{"$ref": "A",').error).toContain('not JSON');
    });
});

describe('the models an editor marks as unusable (unusableModels)', () => {
    const unusable = unusableModels(
        modelsOf({
            Good: { type: 'object' },
            Broken: { type: 'nothing' },
            Older: { $schema: DRAFT_04 },
            Loop: { allOf: [call('Loop')] },
            Tree: { properties: { child: call('Tree') } },
        }),
    );

    it('names those with an error, of another draft or calling themselves without end', () => {
        const text = JSON.stringify({
            $schema: DRAFT_07,
            anyOf: ['Good', 'Broken', 'Older', 'Loop', 'Tree', 'Gone'].map(call),
        });

        expect([...unusable(text)]).toEqual(['Broken', 'Older', 'Loop']);
    });

    it('names none in a schema that calls none, nor in one half written', () => {
        expect(unusable('{"type": "object"}').size).toBe(0);
        expect(unusable('{"$ref": "Bro').size).toBe(0);
    });
});
