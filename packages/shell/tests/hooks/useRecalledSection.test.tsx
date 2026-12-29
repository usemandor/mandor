import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { useRecalledSection } from '../../src/hooks/useRecalledSection.js';
import { shellStore } from '../../src/shell-store.js';

const FIRST = 'mandor://demo/events/item/first';
const SECOND = 'mandor://demo/events/item/second';
const THIRD = 'mandor://demo/events/item/third';

/** The strip of one item: it has the sections given and opens on `params` without them. */
function open(resource: string, sections = ['params', 'schema', 'body'], kind = 'request') {
    return renderHook(() =>
        useRecalledSection({ resource, kind }, (wanted) =>
            wanted !== undefined && sections.includes(wanted) ? wanted : 'params',
        ),
    );
}

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
});

describe('the section an item opens on', () => {
    it('is the one last picked in another item of its kind', () => {
        const first = open(FIRST);

        act(() => {
            first.result.current.pick('body');
        });

        expect(open(SECOND).result.current.section).toBe('body');
    });

    it('stays its own once open, whatever is picked elsewhere afterwards', () => {
        const first = open(FIRST);
        const second = open(SECOND);

        act(() => {
            second.result.current.pick('body');
        });
        first.rerender();

        expect(first.result.current.section).toBe('params');
        expect(open(FIRST).result.current.section).toBe('params');
    });

    it('is the one of its kind of item when it lacks the picked one, which is not forgotten', () => {
        const first = open(FIRST);

        act(() => {
            first.result.current.pick('schema');
        });

        expect(open(SECOND, ['params', 'body']).result.current.section).toBe('params');
        expect(open(THIRD).result.current.section).toBe('schema');
    });

    it('is not moved by going to a use, an error or a result, which only takes that item', () => {
        const first = open(FIRST);

        act(() => {
            first.result.current.go('schema');
        });

        expect(open(FIRST).result.current.section).toBe('schema');
        expect(open(SECOND).result.current.section).toBe('params');
    });

    it('is recalled apart for each kind of strip', () => {
        const first = open(FIRST);

        act(() => {
            first.result.current.pick('body');
        });

        expect(open(SECOND, undefined, 'message').result.current.section).toBe('params');
    });

    it('holds nothing while its strip declared no section', () => {
        renderHook(() => useRecalledSection({ resource: FIRST, kind: 'folder' }, () => ''));

        expect(shellStore.getState().sections).toEqual({});
    });

    it('keeps the strip it names apart from the rest of the resource', () => {
        renderHook(() =>
            useRecalledSection(
                { resource: FIRST, kind: 'message', strip: 'sheet' },
                () => 'payload',
            ),
        );

        expect(shellStore.getState().sections).toEqual({ [`${FIRST} sheet`]: 'payload' });
    });
});
