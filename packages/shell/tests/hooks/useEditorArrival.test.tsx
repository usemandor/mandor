import { cleanup, renderHook } from '@testing-library/react';
import type { CodeEditorHandle } from '@mandor/ui';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { arrivalStore, askArrival, forgetArrival } from '../../src/arrival/arrival.js';
import { useEditorArrival } from '../../src/hooks/useEditorArrival.js';

/** An editor whose text calls `Order` and nothing else. */
function editorRef() {
    const selectReference = vi.fn((name: string) => name === 'Order');
    const handle: CodeEditorHandle = {
        caret: () => 0,
        placeCaret: () => undefined,
        run: () => Promise.resolve(false),
        selectPointer: () => undefined,
        selectReference,
        showLine: () => undefined,
        topLine: () => 1,
        view: () => ({
            height: 0,
            scrollHeight: 0,
            scrollLeft: 0,
            scrollTop: 0,
            scrollWidth: 0,
            width: 0,
        }),
    };

    return { current: handle, selectReference };
}

function mount(editor: ReturnType<typeof editorRef>, text: string | undefined, row?: string) {
    const ref = { current: editor.current };

    return renderHook(
        (shown: string | undefined) => {
            useEditorArrival(() => ref.current, { resource: 'item:a', part: 'schema', row }, shown);
        },
        { initialProps: text },
    );
}

describe('taking an editor to the place asked for', () => {
    afterEach(() => {
        cleanup();
        forgetArrival();
    });

    it('selects the call, once', () => {
        const editor = editorRef();
        const view = mount(editor, '{}');

        act(() => {
            askArrival({ resource: 'item:a', part: 'schema', name: 'Order', after: 'items' });
        });
        view.rerender('{ }');

        expect(editor.selectReference.mock.calls).toEqual([['Order', 'items']]);
        expect(arrivalStore.getState().asked).toBeNull();
    });

    it('waits for the text to be read', () => {
        const editor = editorRef();

        askArrival({ resource: 'item:a', part: 'schema', name: 'Order' });
        const view = mount(editor, undefined);

        expect(editor.selectReference).not.toHaveBeenCalled();

        view.rerender('{}');

        expect(editor.selectReference).toHaveBeenCalledOnce();
    });

    it('leaves the ask when the text does not call the model', () => {
        const editor = editorRef();

        askArrival({ resource: 'item:a', part: 'schema', name: 'Gone' });
        mount(editor, '{}');

        expect(arrivalStore.getState().asked).not.toBeNull();
    });

    it('ignores what was asked of the editor of another row', () => {
        const editor = editorRef();

        askArrival({ resource: 'item:a', part: 'schema', name: 'Order', row: 'onResponse' });
        mount(editor, '{}', 'onBeforeRequest');

        expect(editor.selectReference).not.toHaveBeenCalled();
    });
});
