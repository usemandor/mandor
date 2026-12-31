import { createI18n } from '@mandor/i18n';
import {
    collectionItemEnvelopeSchema,
    connectionFieldsSchema,
    environmentSchema,
    folderSettingsSchema,
    globalsSchema,
    messageItemSchema,
    savedGraphqlSchemaFileSchema,
    socketIoMessageItemSchema,
    workspaceSchema,
} from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { sectionTitle } from '../../src/lib/section-title.js';

const messages = createI18n('es').getFixedT('es', 'conflicts');

/** The keys each file of a workspace holds, which are the parts a person reads. */
const FILES = {
    'an item': Object.keys(collectionItemEnvelopeSchema.shape),
    'a WebSocket message': Object.keys(messageItemSchema.shape),
    'a Socket.IO message': Object.keys(socketIoMessageItemSchema.shape),
    'a request': [
        'method',
        'url',
        'query',
        'headers',
        'pathParams',
        'body',
        'bodySchema',
        'bodyRequired',
        'examples',
        'settings',
        'description',
        'scripts',
        'auth',
    ],
    'a connection': Object.keys(connectionFieldsSchema.shape),
    'an environment': Object.keys(environmentSchema.shape),
    'the globals': Object.keys(globalsSchema.shape),
    'a folder': Object.keys(folderSettingsSchema.shape),
    'a workspace': Object.keys(workspaceSchema.shape),
    'a GraphQL schema': Object.keys(savedGraphqlSchemaFileSchema.shape),
    'a model': ['description', 'schema', 'origin'],
    'a response': [
        'status',
        'contentType',
        'body',
        'description',
        'responseDescription',
        'headers',
        'cookies',
        'schema',
        'origin',
    ],
    'an origin': ['formatVersion', 'name', 'workspaces'],
};

describe('what a part of an entity is called (section-title)', () => {
    it('uses the words of the app for a part it knows', () => {
        expect(sectionTitle(messages, 'headers')).toBe('Headers');
        expect(sectionTitle(messages, 'body')).toBe('Body');
    });

    it.each(Object.entries(FILES))('has a name for each part of %s', (_file, keys) => {
        const unnamed = keys.filter((key) => sectionTitle(messages, key) === 'Otros cambios');

        expect(unnamed).toEqual([]);
    });

    it('never shows a key nobody named', () => {
        expect(sectionTitle(messages, 'brandNew')).toBe('Otros cambios');
    });
});
