import { act, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ExportRequestDoor } from '../../src/export/components/dialog/ExportRequestDoor.js';
import { requestExport } from '../../src/export/lib/export-request.js';

describe('the door of an export', () => {
    it('opens the export on the collection whose line rang', () => {
        const onOpen = vi.fn();

        render(<ExportRequestDoor onOpen={onOpen} scope="collection" />);
        act(() => {
            requestExport({ scope: 'collection', collection: 'pedidos' });
        });

        expect(onOpen).toHaveBeenCalledWith('pedidos');
    });

    it('answers only the rings of its scope', () => {
        const collection = vi.fn();
        const workspace = vi.fn();

        render(
            <>
                <ExportRequestDoor onOpen={collection} scope="collection" />
                <ExportRequestDoor onOpen={workspace} scope="workspace" />
            </>,
        );
        act(() => {
            requestExport({ scope: 'workspace' });
        });

        expect(workspace).toHaveBeenCalledWith(undefined);
        expect(collection).not.toHaveBeenCalled();
    });

    it('stops listening when it leaves the window', () => {
        const onOpen = vi.fn();
        const view = render(<ExportRequestDoor onOpen={onOpen} scope="collection" />);

        view.unmount();
        requestExport({ scope: 'collection', collection: 'pedidos' });

        expect(onOpen).not.toHaveBeenCalled();
    });
});
