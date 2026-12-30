import { MessagesProvider, useMessages } from '@mandor/i18n';
import { createOrigin } from '@mandor/schema';
import { cleanup, renderHook } from '@testing-library/react';
import { createElement, type PropsWithChildren } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { ASKS_NAME, ORIGIN_BODY } from '../src/lib/origin-question.js';

const LOCAL = createOrigin({ id: 'local', name: 'Local' });

const TEAM = createOrigin({ id: 'team', name: 'Team', url: 'https://github.com/team/api.git' });

function english() {
    const wrapper = ({ children }: PropsWithChildren) =>
        createElement(MessagesProvider, { preferences: { language: 'en' } }, children);

    return renderHook(() => useMessages('origins'), { wrapper }).result.current;
}

afterEach(cleanup);

describe('what emptying an origin says it takes', () => {
    it.each([
        [LOCAL, 0, 'Its workspaces and global variables are removed.'],
        [LOCAL, 1, 'Its workspace and global variables are removed. You can'],
        [TEAM, 1, 'Its workspace and global variables are removed, also for everyone'],
        [LOCAL, 2, 'Its 2 workspaces and global variables are removed. You can'],
        [TEAM, 3, 'also for everyone who shares it'],
    ])('of %o with %i workspaces reads %s', (origin, workspaces, text) => {
        const stake = { pending: null, workspaces };

        expect(ORIGIN_BODY.empty(english(), { origin, stake })).toContain(text);
    });
});

describe('what removing an origin says it takes', () => {
    it.each([
        [null, 'stays at its URL.'],
        [0, 'stays at its URL.'],
        [4, '4 unsynced changes are lost'],
    ])('with %s changes not synced reads %s', (pending, text) => {
        const stake = { pending, workspaces: 1 };

        expect(ORIGIN_BODY.remove(english(), { origin: TEAM, stake })).toContain(text);
    });

    it('asks for the name typed only to remove', () => {
        expect(ASKS_NAME).toEqual({ empty: false, remove: true });
    });
});
