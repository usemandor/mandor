import { describe, expect, it } from 'vitest';

import { rulingEnvironmentId } from '../src/lib/ruling-environment.js';

function held(...ids: string[]) {
    return ids.map((id) => ({ id, name: id, variables: [] }));
}

const STATE = {
    activeEnvironmentIds: { events: 'dev' },
    defaultEnvironmentIds: { events: 'prod' },
    environments: held('dev', 'prod', 'stage'),
};

describe('the environment that rules what a folder sends', () => {
    it('is the one the app chose, over the one of the window', () => {
        expect(rulingEnvironmentId(STATE, 'events', 'stage')).toBe('stage');
    });

    it('is the default of the workspace when the app chose none', () => {
        expect(rulingEnvironmentId(STATE, 'events', null)).toBe('prod');
    });

    it('is the one of the window when the app makes no choice of its own', () => {
        expect(rulingEnvironmentId(STATE, 'events', undefined)).toBe('dev');
        expect(
            rulingEnvironmentId({ ...STATE, activeEnvironmentIds: {} }, 'events', undefined),
        ).toBe('prod');
    });

    it('is none for a workspace with neither a choice nor a default', () => {
        expect(rulingEnvironmentId(STATE, 'otro', undefined)).toBeNull();
    });

    /** Deleted here or on another machine: the id stays written where nobody can see it. */
    it('passes over an id the list no longer holds, level by level', () => {
        expect(rulingEnvironmentId(STATE, 'events', 'gone')).toBe('dev');
        expect(
            rulingEnvironmentId({ ...STATE, environments: held('prod') }, 'events', 'gone'),
        ).toBe('prod');
        expect(
            rulingEnvironmentId({ ...STATE, environments: held('stage') }, 'events', 'gone'),
        ).toBeNull();
    });

    it('takes every id at its word while the list is empty, as it may not be read', () => {
        expect(rulingEnvironmentId({ ...STATE, environments: [] }, 'events', 'gone')).toBe('gone');
        expect(rulingEnvironmentId({ ...STATE, environments: [] }, 'events', undefined)).toBe(
            'dev',
        );
    });
});
