import { useMessages } from '@mandor/i18n';
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { changeTitleOf } from '../../src/lib/change-title.js';
import { titleOf, Wrapper } from '../support/change-fixtures.js';

/** The words of the page as the window puts them. */
function words(): Messages {
    return renderHook(() => useMessages('changes'), { wrapper: Wrapper }).result.current;
}

type Messages = Parameters<typeof changeTitleOf>[0];

afterEach(() => {
    cleanup();
});

describe('the title of a change (changeTitleOf)', () => {
    let messages: Messages;

    beforeEach(() => {
        messages = words();
    });

    it('is the name alone for an edit whose name says what it is', () => {
        expect(changeTitleOf(messages, titleOf(), 'Team')).toContain('Get users');
        expect(changeTitleOf(messages, titleOf(), 'Team')).not.toMatch(/request/i);
    });

    it('says the kind before the name of anything else', () => {
        const title = changeTitleOf(
            messages,
            titleOf({ verb: 'delete', what: 'collection', name: 'Users' }),
            'Team',
        );

        expect(title).toMatch(/collection.*Users/i);
    });

    it('counts several things instead of naming them', () => {
        const title = changeTitleOf(messages, titleOf({ count: 3, name: '' }), 'Team');

        expect(title).toContain('3');
    });

    it('counts each kind it wrote, the two that weigh most and how many more', () => {
        const folders = {
            verb: 'create',
            what: 'folder',
            name: '',
            count: 2,
            also: { what: 'request', count: 17 },
        } as const;

        expect(changeTitleOf(messages, titleOf(folders), 'Team')).toBe(
            'Create 2 folders and 17 requests',
        );
        expect(changeTitleOf(messages, titleOf({ ...folders, count: 1, more: 3 }), 'Team')).toBe(
            'Create 1 folder, 17 requests and 3 more',
        );
        expect(
            changeTitleOf(
                messages,
                titleOf({ ...folders, also: { what: 'globals', count: 1 } }),
                'Team',
            ),
        ).toBe('Create 2 folders and globals');
    });

    it('names the origin that was emptied and both names of a rename', () => {
        expect(changeTitleOf(messages, titleOf({ verb: 'empty' }), 'Team')).toContain('Team');
        expect(
            changeTitleOf(messages, titleOf({ verb: 'rename', from: 'Old', name: 'New' }), 'Team'),
        ).toMatch(/Old.*New/);
    });

    it('says a change that took another one back as taking it back', () => {
        const back = changeTitleOf(messages, titleOf({ undoes: 'restore' }), 'Team');

        expect(back).not.toBe(changeTitleOf(messages, titleOf(), 'Team'));
    });
});
