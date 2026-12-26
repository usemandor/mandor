import { describe, expect, it, vi } from 'vitest';

import { onExportRequested, requestExport } from '../../src/export/lib/export-request.js';

describe('the doorbell of the exports', () => {
    it('tells whoever listens what asked to leave', () => {
        const heard = vi.fn();
        const stop = onExportRequested(heard);

        requestExport({ scope: 'collection', collection: 'pedidos' });
        stop();

        expect(heard).toHaveBeenCalledWith({ scope: 'collection', collection: 'pedidos' });
    });

    it('stops telling a listener that walked away', () => {
        const heard = vi.fn();

        onExportRequested(heard)();
        requestExport({ scope: 'collection', collection: 'pedidos' });

        expect(heard).not.toHaveBeenCalled();
    });
});
