import type { Environment, Variable } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { serversOfHead } from '../../src/workspace/servers-of-head.js';

function variable(name: string, value: string, overrides: Partial<Variable> = {}): Variable {
    return { name, value, enabled: true, secret: false, ...overrides };
}

function environment(variables: Variable[]): Environment {
    return { id: 'local', name: 'Local', variables };
}

function serversOf(environments: Environment[], head = '{{baseUrl}}', filled = false) {
    return serversOfHead(head, { environments, globals: [], levels: [], filled });
}

const LOCAL = environment([variable('baseUrl', 'http://127.0.0.1')]);

describe('the servers one head stands for', () => {
    it('takes the address from the value of a single variable, as the person wrote it', () => {
        expect(serversOf([LOCAL]).map(({ name, url }) => [name, url])).toEqual([
            ['Local', 'http://127.0.0.1'],
        ]);
    });

    /** A path opens with its own slash: one left at the end of the server would be written twice. */
    it('leaves no slash at the end of a server, in its url or in the value that ends it', () => {
        const [whole] = serversOf([environment([variable('baseUrl', 'http://x.test/api//')])]);
        const [filled] = serversOf(
            [environment([variable('baseUrl', 'http://x.test/')])],
            '{{baseUrl}}',
            true,
        );
        const [named] = serversOf([environment([variable('host', 'x.test/')])], 'https://{{host}}');

        expect(whole?.variables).toEqual({});
        expect(whole?.url).toBe('http://x.test/api');
        expect(filled?.url).toBe('http://x.test');
        expect(named?.variables).toEqual({ host: { default: 'x.test' } });
    });

    it('answers no environment server when none gives the variable a value', () => {
        const off = environment([variable('baseUrl', 'http://127.0.0.1', { enabled: false })]);
        const empty = environment([variable('baseUrl', '')]);

        expect(serversOf([environment([]), off, empty])).toEqual([
            {
                name: 'baseUrl',
                url: '{baseUrl}',
                protocol: 'http',
                security: [],
                variables: { baseUrl: { default: '' } },
                extras: {},
            },
        ]);
    });

    it('writes the values into the url when asked, and keeps what has none to fill', () => {
        const [server] = serversOf(
            [environment([variable('host', 'x.test'), variable('tenant', '')])],
            'https://{{host}}/{{tenant}}',
            true,
        );

        expect(server).toMatchObject({
            url: 'https://x.test/{tenant}',
            variables: { tenant: { default: '' } },
        });
        expect(Object.keys(server?.variables ?? {})).toEqual(['tenant']);
    });

    it('speaks the value as the url, its braces the placeholders they are', () => {
        const [server] = serversOf([
            environment([
                variable('baseUrl', 'http://127.0.0.1:{{port}}'),
                variable('port', '5123'),
            ]),
        ]);

        expect(server).toMatchObject({
            url: 'http://127.0.0.1:{port}',
            protocol: 'http',
            variables: { port: { default: '5123' } },
        });
    });

    it('leaves a placeholder empty when its variable is missing, off or secret', () => {
        const [server] = serversOf([
            environment([
                variable('baseUrl', '{{scheme}}://a.b/{{x}}'),
                variable('scheme', 'https', { enabled: false }),
                variable('x', 's3cr3t', { secret: true }),
            ]),
        ]);

        expect(server?.url).toBe('{scheme}://a.b/{x}');
        expect(server?.variables).toEqual({ scheme: { default: '' }, x: { default: '' } });
    });

    it('names repeated environments apart', () => {
        expect(serversOf([LOCAL, LOCAL, LOCAL]).map(({ name }) => name)).toEqual([
            'Local',
            'Local (2)',
            'Local (3)',
        ]);
    });

    it('leaves the other variables of the environment out', () => {
        const [server] = serversOf([environment([...LOCAL.variables, variable('token', 's')])]);

        expect(server?.variables).toEqual({});
    });
});
