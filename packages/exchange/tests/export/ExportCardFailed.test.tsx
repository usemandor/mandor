import { failure, success } from '@mandor/ipc';
import { bridge } from '@mandor/shell';
import { byPart } from '@mandor/ui/testing';
import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    answer,
    card,
    closeExportWindow,
    openExportWindow,
    press,
    push,
    settle,
    startExporting,
    states,
    TWO,
    wait,
} from '../support/export-window.js';

beforeEach(openExportWindow);

afterEach(closeExportWindow);

describe('an export that could not be written, in the card (ExportFailedList)', () => {
    it('stays with why it failed, and writes it again when asked', async () => {
        await startExporting();
        push(TWO);
        await answer(failure('fs-write', 'EPERM'));
        await wait(2000);

        expect(screen.getByRole('region', { name: 'Not exported' })).toBeDefined();
        expect(states()).toEqual(['failed']);
        expect(byPart('card-row').textContent).toContain('Pasarela');
        expect(byPart('card-row').textContent).toContain('could not save');

        await press('Retry Pasarela');

        expect(screen.getByRole('region', { name: 'Exporting' })).toBeDefined();
        expect(states()).toEqual(['waiting', 'waiting']);

        push(TWO);

        expect(states()).toEqual(['running', 'waiting']);

        await answer(success({ path: '/tmp/out' }));

        expect(states()).toEqual(['done', 'done']);
    });

    it('takes two presses on another go for one', async () => {
        await startExporting();
        push(TWO);
        await answer(failure('fs-write', 'EPERM'));

        const again = screen.getByRole('button', { name: 'Retry Pasarela' });

        act(() => {
            again.click();
            again.click();
        });
        await settle();

        expect(bridge.export.retry).toHaveBeenCalledOnce();
    });

    it('tells in the card itself why it could not be written again', async () => {
        await startExporting();
        push(TWO);
        await answer(failure('fs-write', 'EPERM'));
        await press('Retry Pasarela');
        await answer(failure('fs-full', 'ENOSPC'));

        expect(screen.getByRole('region', { name: 'Not exported' })).toBeDefined();
        expect(byPart('card-row').textContent).toContain('no space left');
        expect(document.querySelector('[data-part="toast"]')).toBeNull();
    });

    it('is dropped with its X, and main told to let go of it', async () => {
        await startExporting();
        push(TWO);
        await answer(failure('fs-write', 'EPERM'));
        await press('Discard');

        expect(card()).toBeNull();
        expect(bridge.export.stop).toHaveBeenCalledOnce();
    });

    it('goes when another export starts', async () => {
        await startExporting();
        push(TWO);
        await answer(failure('fs-write', 'EPERM'));
        await startExporting();

        expect(card()).toBeNull();
    });
});
