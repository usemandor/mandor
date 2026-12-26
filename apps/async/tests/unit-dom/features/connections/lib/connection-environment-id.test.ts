import { createEnvironment } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { connectionEnvironmentId } from '../../../../../src/renderer/features/connections/lib/connection-environment-id.js';

const STATE = {
    activeEnvironmentIds: { events: 'dev' },
    defaultEnvironmentIds: { events: 'base' },
    environments: ['base', 'dev', 'prod'].map((id) =>
        createEnvironment({ id, name: id, variables: [] }),
    ),
};

describe('the environment that rules a connection', () => {
    it.each([
        ['its own', 'prod', 'prod'],
        ['the one of the window when it pinned none', null, 'dev'],
        ['the one of the window when the one it pinned is gone', 'deleted', 'dev'],
    ])('is %s', (_name, environmentId, ruling) => {
        expect(connectionEnvironmentId(STATE, 'events', { environmentId })).toBe(ruling);
    });

    it('is the default of the workspace when the window chose none', () => {
        const state = { ...STATE, activeEnvironmentIds: {} };

        expect(connectionEnvironmentId(state, 'events', { environmentId: null })).toBe('base');
    });
});
