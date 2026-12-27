import { describe, expect, it } from 'vitest';

import { composeScope, resolveText } from '../../src/index.js';

describe('composeScope', () => {
    it('orders the four levels from strongest to weakest', () => {
        const scope = composeScope({
            script: { host: 'from-script' },
            environment: { host: 'from-environment' },
            globals: { host: 'from-globals' },
            dynamic: { host: 'from-dynamic' },
        });

        expect(scope.map((level) => level.name)).toEqual([
            'script',
            'environment',
            'globals',
            'dynamic',
        ]);
    });

    it('keeps the four levels present and empty when nothing provides values', () => {
        const scope = composeScope({});

        expect(scope).toEqual([
            { name: 'script', values: {}, secret: [] },
            { name: 'environment', values: {}, secret: [] },
            { name: 'globals', values: {}, secret: [] },
            { name: 'dynamic', values: {}, secret: [] },
        ]);
    });

    /** The mark is of the name: a value a script puts under it is as secret as the one it covers. */
    it('keeps a name declared secret as a secret when a script sets it', () => {
        const scope = composeScope({
            script: { TOKEN: 'fr3sh', page: '2' },
            markedSecret: ['TOKEN'],
            environment: { TOKEN: 'tok_abcdefgh' },
            secret: ['TOKEN'],
        });
        const { text, used } = resolveText('{{TOKEN}}/{{page}}', scope);

        expect(text).toBe('fr3sh/2');
        expect(used).toEqual([
            { name: 'TOKEN', level: 'script', secret: true },
            { name: 'page', level: 'script', secret: false },
        ]);
    });

    it('keeps a name declared secret as a secret when the person hands it', () => {
        const scope = composeScope({
            handed: { TOKEN: 'fr3sh', page: '2' },
            markedSecret: ['TOKEN'],
        });
        const { used } = resolveText('{{TOKEN}}/{{page}}', scope);

        expect(used).toEqual([
            { name: 'TOKEN', level: 'handed', secret: true },
            { name: 'page', level: 'handed', secret: false },
        ]);
    });

    /** A level only holds as secret the names it was told are: the others carry the field empty. */
    it('marks as secret the names the environment declared secret', () => {
        const scope = composeScope({ environment: { TOKEN: 'tok_abcdefgh' }, secret: ['TOKEN'] });

        expect(scope.map((level) => level.secret)).toEqual([[], ['TOKEN'], [], []]);
    });

    /** `--var` beats every file, folders included; a script, which runs later, beats it. */
    it('puts what the person handed under the script level and above every level on disk', () => {
        const scope = composeScope({
            script: { region: 'from-script' },
            handed: { host: 'from-person', region: 'from-person' },
            chain: [{ level: 'folder', name: 'Orders', values: { host: 'from-folder' } }],
            environment: { host: 'from-environment' },
        });

        expect(scope.map((level) => level.name)).toEqual([
            'script',
            'handed',
            'folder',
            'environment',
            'globals',
            'dynamic',
        ]);
        expect(resolveText('{{host}} {{region}}', scope).text).toBe('from-person from-script');
    });

    /** What a script set beats everything written, on disk or by the person who ran it. */
    it('lets the script level win over every other level when it has a value', () => {
        const scope = composeScope({
            script: { host: 'from-script' },
            environment: { host: 'from-environment' },
        });

        expect(resolveText('{{host}}', scope).text).toBe('from-script');
    });
});

describe('composeScope with a folder chain', () => {
    const chain = [
        { level: 'folder', name: 'Hoy', values: { level: 'subcarpeta' } },
        { level: 'folder', name: 'Altas', values: { level: 'carpeta' } },
        { level: 'collection', name: 'Pagos', values: { level: 'coleccion', base: 'b' } },
    ] as const;

    function winner(values: Parameters<typeof composeScope>[0]): string {
        return resolveText('{{level}}', composeScope(values)).text;
    }

    /** The order of Bruno and Insomnia: the closest folder, then the environment, then the collection. */
    it.each([
        ['subfolder, folder, environment, collection, workspace', chain, true, 'subcarpeta'],
        ['no folders', chain.slice(2), true, 'entorno'],
        ['no folders and no environment', chain.slice(2), false, 'coleccion'],
        ['only the globals', [], false, 'globals'],
    ] as const)(
        'with %s, the value comes from the strongest',
        (_case, levels, withEnv, expected) => {
            expect(
                winner({
                    chain: levels,
                    ...(withEnv ? { environment: { level: 'entorno' } } : {}),
                    globals: { level: 'globals' },
                }),
            ).toBe(expected);
        },
    );

    it('puts folders above the environment and the collection below it, each with its name', () => {
        const scope = composeScope({ chain });

        expect(scope.map((level) => [level.name, level.label])).toEqual([
            ['script', undefined],
            ['folder', 'Hoy'],
            ['folder', 'Altas'],
            ['environment', undefined],
            ['collection', 'Pagos'],
            ['globals', undefined],
            ['dynamic', undefined],
        ]);
    });

    it('keeps a folder value that names a secret of the environment secret', () => {
        const scope = composeScope({
            chain: [{ level: 'folder', name: 'Hoy', values: { auth: 'Bearer {{token}}' } }],
            environment: { token: 'tok_abcdefgh' },
            secret: ['token'],
        });
        const result = resolveText('{{auth}}', scope);

        expect(result.text).toBe('Bearer tok_abcdefgh');
        expect(result.used).toEqual([
            { name: 'auth', level: 'folder', secret: false },
            { name: 'token', level: 'environment', secret: true },
        ]);
    });
});

describe('composeScope with the globals of the origin', () => {
    it('puts them under the collection and keeps their secrets secret', () => {
        const scope = composeScope({
            environment: { host: 'env' },
            globals: { host: 'global', token: 'tok_abcdefgh' },
            globalsSecret: ['token'],
        });

        expect(resolveText('{{host}}', scope).text).toBe('env');
        expect(resolveText('{{token}}', scope).used).toEqual([
            { name: 'token', level: 'globals', secret: true },
        ]);
    });
});
