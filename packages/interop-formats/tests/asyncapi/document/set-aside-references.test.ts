import { describe, expect, it } from 'vitest';

import { referencesSetAside } from '../../../src/asyncapi/document/set-aside-references.js';

const NODE = { $ref: '#/components/schemas/Node' };
const MESSAGE = { $ref: '#/components/messages/Sent' };

function written(node: unknown): string {
    return JSON.stringify({
        channels: { a: { publish: { message: MESSAGE } } },
        components: {
            messages: { Sent: { payload: NODE } },
            schemas: { Node: node },
        },
    });
}

describe('the references kept from the parser', () => {
    it('sets aside those to a model that holds itself and puts them back where they were', () => {
        const aside = referencesSetAside(written({ items: { ...NODE, description: 'child' } }));
        const read: unknown = JSON.parse(aside?.text ?? '{}');

        expect(aside?.text).not.toContain('"$ref":"#/components/schemas/Node"');
        expect(aside?.text).toContain('"$ref":"#/components/messages/Sent"');

        aside?.restore(read);

        expect(JSON.stringify(read)).toBe(JSON.stringify(aside?.declared));
    });

    it('leaves a document that calls no model for the parser to read as it is', () => {
        const inline = { channels: {}, components: { schemas: { Node: { type: 'string' } } } };

        expect(referencesSetAside(JSON.stringify(inline))).toBeUndefined();
    });

    it('sets aside those that name a model whole, which the message keeps as said', () => {
        const aside = referencesSetAside(written({ type: 'string' }));

        expect(aside?.text).not.toContain('"$ref":"#/components/schemas/Node"');
    });

    it('leaves to the parser a text it cannot read and an anchor that holds itself', () => {
        expect(referencesSetAside('a: [')).toBeUndefined();
        expect(referencesSetAside('a: &a { b: *a }')).toBeUndefined();
        expect(referencesSetAside('- a list')).toBeUndefined();
    });
});
