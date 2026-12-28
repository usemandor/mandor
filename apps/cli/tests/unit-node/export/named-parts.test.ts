import type { WorkspaceData } from '@mandor/interop-core';
import { createConnection, createEnvironment } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { UsageError } from '../../../src/cli/usage-error.js';
import {
    besideNamed,
    type NamedParts,
    refuseNoPlace,
    refuseNoPlaceBeside,
    withNamed,
} from '../../../src/export/named-parts.js';
import { writtenFormats } from '../../../src/import/app-imports.js';
import type { AppName } from '../../../src/repos/app-names.js';

const NOBODY: NamedParts = { connection: [], doc: [], environment: [] };

function doc(title: string, name: string) {
    return { name, title, text: title, body: title };
}

function environment(id: string, name: string, variable = 'baseUrl') {
    const said = { name: variable, value: 'https://a.test', enabled: true, secret: false };

    return createEnvironment({ id, name, variables: [said] });
}

const DATA: WorkspaceData = {
    name: 'Payments',
    connections: [
        createConnection({ id: 'live', name: 'Live', url: 'wss://a.test' }),
        createConnection({ id: 'feed', name: 'Feed', transport: 'graphql', url: 'wss://b.test' }),
    ],
    environments: [
        environment('local', 'Local'),
        environment('prod', 'Production'),
        environment('bare', 'Bare', 'host'),
    ],
    globals: [],
    docs: [doc('Errors', 'errors.md'), doc('Getting started', 'intro.md')],
    collections: [],
};

function formatOf(app: AppName, id: string) {
    const found = writtenFormats(app).find((format) => format.id === id);

    if (found === undefined) {
        throw new Error(`no format ${id}`);
    }

    return found;
}

describe('what a delivery names one by one', () => {
    it('is kept alone, in the order it is asked, by any name it answers to', () => {
        const kept = withNamed(DATA, {
            connection: ['feed', 'Feed'],
            doc: ['intro', 'errors.md'],
            environment: ['prod', 'Local'],
        });

        expect(kept.connections.map(({ name }) => name)).toEqual(['Feed']);
        expect(kept.docs.map(({ title }) => title)).toEqual(['Getting started', 'Errors']);
        expect(kept.environments.map(({ name }) => name)).toEqual(['Production', 'Local']);
        expect(withNamed(DATA, { ...NOBODY, doc: ['Getting started'] }).docs).toHaveLength(1);
    });

    it('leaves whole what nobody names', () => {
        expect(withNamed(DATA, NOBODY)).toEqual(DATA);
    });

    it('is an error that lists what there is when nothing answers to a name', () => {
        const asked = (named: Partial<NamedParts>) => () =>
            withNamed(DATA, { ...NOBODY, ...named });

        expect(asked({ environment: ['Staging'] })).toThrow(UsageError);
        expect(asked({ environment: ['Staging'] })).toThrow(
            'No environment is named "Staging". The workspace has: Local, Production, Bare.',
        );
        expect(asked({ doc: ['Errors', 'Terms', 'Prices'] })).toThrow(
            'No doc is named "Terms", "Prices". The workspace has: Errors, Getting started.',
        );
        expect(() =>
            withNamed({ ...DATA, connections: [] }, { ...NOBODY, connection: ['Live'] }),
        ).toThrow('No connection is named "Live". The workspace has: none.');
    });
});

describe('what goes along with a collection', () => {
    it('is its environments, and a doc or a connection only when it is named', () => {
        const openapi = formatOf('request', 'openapi');
        const asyncapi = formatOf('realtime', 'asyncapi');

        expect(besideNamed(openapi, NOBODY)).toEqual(['environment']);
        expect(besideNamed(openapi, { ...NOBODY, doc: ['Errors'] })).toEqual([
            'environment',
            'doc',
        ]);
        expect(besideNamed(asyncapi, NOBODY)).toEqual([]);
        expect(besideNamed(asyncapi, { ...NOBODY, connection: ['Live'] })).toEqual(['connection']);
        expect(besideNamed(formatOf('request', 'postman'), NOBODY)).toEqual([]);
    });
});

describe('a format with no place for what is named', () => {
    const doc = { ...NOBODY, doc: ['Errors'] };
    const environment = { ...NOBODY, environment: ['Local'] };

    it('is refused for a kind it never takes beside a collection', () => {
        const mandor = formatOf('request', 'mandor');
        const asyncapi = formatOf('realtime', 'asyncapi');
        const refused =
            (...asked: Parameters<typeof refuseNoPlaceBeside>) =>
            () => {
                refuseNoPlaceBeside(...asked);
            };

        expect(refused(mandor, 'collection', doc)).toThrow(UsageError);
        expect(refused(mandor, 'collection', doc)).toThrow(
            'mandor has no place for the doc "Errors" in the export of a collection.',
        );
        expect(refused(asyncapi, 'workspace', environment)).toThrow(
            'asyncapi has no place for the environment "Local" in the export of a workspace.',
        );
        expect(refused(mandor, 'workspace', doc)).not.toThrow();
        expect(refused(asyncapi, 'collection', doc)).not.toThrow();
        expect(refused(mandor, 'collection', NOBODY)).not.toThrow();
    });

    it('is refused for the one thing it leaves out, as the dialog bars it', () => {
        const openapi = formatOf('request', 'openapi');
        const asyncapi = formatOf('realtime', 'asyncapi');
        const postman = formatOf('request', 'postman');
        const both = { ...NOBODY, connection: ['Live', 'Feed'] };
        const refused = (format: typeof openapi, named: NamedParts) => () => {
            refuseNoPlace(format, withNamed(DATA, named), named);
        };

        expect(refused(asyncapi, both)).toThrow('asyncapi has no place for the connection "Feed".');
        expect(refused(postman, doc)).toThrow('postman has no place for the doc "Errors".');
        expect(refused(openapi, { ...NOBODY, environment: ['Local', 'Bare'] })).toThrow(
            'openapi has no place for the environment "Bare". A server is an environment with a value for what goes before the path of a request.',
        );
        expect(refused(openapi, environment)).not.toThrow();
        const filed = {
            ...DATA,
            docs: DATA.docs.slice(0, 1).map((one) => ({ ...one, folder: ['Guides'] })),
        };

        expect(() => {
            refuseNoPlace(postman, filed, doc);
        }).toThrow('postman has no place for the doc "Errors".');
        // What nobody named goes as it always did: the format leaves it out, and that is no mistake.
        expect(refused(openapi, NOBODY)).not.toThrow();
    });
});
