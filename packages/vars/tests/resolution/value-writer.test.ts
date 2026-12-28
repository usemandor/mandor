import type { Environment, Variable } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { valueWriter } from '../../src/resolution/value-writer.js';

const SECRET = 's3cr3t-value';

function variable(name: string, value: string, flags: Partial<Variable> = {}): Variable {
    return { name, value, enabled: true, secret: false, ...flags };
}

function environment(id: string, variables: Variable[]): Environment {
    return { id, name: id, variables };
}

const ENVIRONMENTS = [
    environment('prod', [
        variable('host', 'api.test'),
        variable('token', SECRET, { secret: true }),
        variable('authorization', 'Bearer {{token}}'),
        variable('off', 'x', { enabled: false }),
    ]),
    environment('local', [variable('host', 'localhost')]),
];

const WHOLE = { folders: [], collection: [] };

describe('writing the values of variables into texts that leave', () => {
    it('writes the chosen environment, and leaves what no level defines as written', () => {
        const writer = valueWriter({
            environments: ENVIRONMENTS,
            environmentId: 'prod',
            globals: [],
        });
        const write = writer.at(WHOLE);

        expect(write('https://{{host}}/{{off}}/{{gone}}')).toBe(
            'https://api.test/{{off}}/{{gone}}',
        );
        expect(writer.unwritten()).toEqual(['gone', 'off']);
    });

    it('never writes a secret, on its own or inside a value that names it', () => {
        const writer = valueWriter({
            environments: ENVIRONMENTS,
            environmentId: 'prod',
            globals: [],
        });
        const written = writer.at(WHOLE)('{{token}} {{authorization}}');

        expect(written).toBe('{{token}} Bearer {{token}}');
        expect(writer.unwritten()).toEqual(['token']);
    });

    it('holds the mark of a name against a folder, a collection and the globals that define it', () => {
        const writer = valueWriter({
            environments: ENVIRONMENTS,
            environmentId: 'local',
            globals: [variable('token', SECRET)],
        });
        const write = writer.at({
            folders: [[variable('token', SECRET), variable('auth', 'Bearer {{token}}')]],
            collection: [variable('token', SECRET)],
        });

        expect(write('{{token}} {{auth}} {{host}}')).toBe('{{token}} Bearer {{token}} localhost');
    });

    it('gives the folder the last word, the environment next and the collection after it', () => {
        const writer = valueWriter({
            environments: ENVIRONMENTS,
            environmentId: 'prod',
            globals: [variable('rest', 'global')],
        });
        const write = writer.at({
            folders: [[variable('a', 'near')], [variable('a', 'far')]],
            collection: [variable('host', 'base'), variable('b', 'base')],
        });

        expect(write('{{a}} {{host}} {{b}} {{rest}}')).toBe('near api.test base global');
    });

    it('reads the environment a connection names, and the chosen one when that one is gone', () => {
        const writer = valueWriter({
            environments: ENVIRONMENTS,
            environmentId: 'prod',
            globals: [],
        });

        expect(writer.at({ ...WHOLE, environmentId: 'local' })('{{host}}')).toBe('localhost');
        expect(writer.at({ ...WHOLE, environmentId: 'deleted' })('{{host}}')).toBe('api.test');
    });

    it('writes nothing into a head, and tells only what no environment gives a value', () => {
        const writer = valueWriter({
            environments: ENVIRONMENTS,
            environmentId: null,
            globals: [],
        });
        const head = writer.at({ ...WHOLE, ofServers: true });

        expect(head('{{host}}/{{gone}}/{{token}}')).toBe('{{host}}/{{gone}}/{{token}}');
        expect(writer.unwritten()).toEqual(['gone', 'token']);
    });

    it('judges a head by the environments whose servers go out, when they are named', () => {
        const writer = valueWriter({
            environments: [...ENVIRONMENTS, environment('bare', [])],
            environmentId: null,
            globals: [],
            serving: ['bare'],
        });

        writer.at({ ...WHOLE, ofServers: true })('{{host}}');

        expect(writer.unwritten()).toEqual(['host']);
    });

    it('judges a head with no environment to ask by the levels alone', () => {
        const writer = valueWriter({ environments: [], environmentId: null, globals: [] });
        const head = writer.at({ folders: [], collection: [variable('a', 'b')], ofServers: true });

        head('{{a}}/{{$uuid}}/{{gone}}');

        expect(writer.unwritten()).toEqual(['gone']);
        expect(writer.generated()).toEqual(['$uuid']);
    });

    it('leaves a text that names nothing byte for byte', () => {
        const writer = valueWriter({ environments: [], environmentId: null, globals: [] });

        expect(writer.at(WHOLE)('a \\{{literal}} brace')).toBe('a \\{{literal}} brace');
    });
});

describe('a value made anew on every send', () => {
    it('stays written, so a document is the same each time, and is named apart', () => {
        const writer = valueWriter({ environments: [], environmentId: null, globals: [] });
        const text = '{{$uuid}} {{$timestamp}} {{$randomInt}} {{gone}}';

        expect(writer.at(WHOLE)(text)).toBe(text);
        expect(writer.generated()).toEqual(['$randomInt', '$timestamp', '$uuid']);
        expect(writer.unwritten()).toEqual(['gone']);
    });

    it('names the other names of $uuid among them', () => {
        const writer = valueWriter({ environments: [], environmentId: null, globals: [] });

        writer.at(WHOLE)('{{$guid}} {{$randomUUID}}');

        expect(writer.generated()).toEqual(['$guid', '$randomUUID']);
        expect(writer.unwritten()).toEqual([]);
    });

    it('tells which level gives a name its value, as written, and nothing of a secret', () => {
        const writer = valueWriter({
            environments: ENVIRONMENTS,
            environmentId: 'prod',
            globals: [],
        });
        const find = writer.lookupAt(WHOLE);

        expect(find('authorization')).toMatchObject({
            level: 'environment',
            value: 'Bearer {{token}}',
        });
        expect(find('token')).toBeUndefined();
    });
});
