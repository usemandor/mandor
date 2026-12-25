import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { AlertFrame } from '../../src/components/dialog/AlertFrame.js';
import { Dialog } from '../../src/components/dialog/Dialog.js';
import { TooltipProvider } from '../../src/components/tooltip/TooltipProvider.js';

type WindowProps = { asking: boolean; open: boolean };

function Window({ asking, open }: WindowProps) {
    return (
        <TooltipProvider>
            <Dialog closeLabel="Close" onOpenChange={vi.fn()} open={open} title="Settings">
                <p>What the dialog holds</p>
            </Dialog>
            <AlertFrame onOpenChange={vi.fn()} open={asking} title="Discard the changes?">
                <button type="button">Discard</button>
            </AlertFrame>
        </TooltipProvider>
    );
}

function veiled(): boolean {
    return document.documentElement.hasAttribute('data-veiled');
}

/** What floats over a dialog stands elsewhere, and only the window can tell it that one is open. */
describe('the window a dialog covers', () => {
    it('says so while the dialog is open, and no longer', () => {
        const view = render(<Window asking={false} open={false} />);

        expect(veiled()).toBe(false);

        view.rerender(<Window asking={false} open />);
        expect(veiled()).toBe(true);

        view.rerender(<Window asking={false} open={false} />);
        expect(veiled()).toBe(false);
    });

    it('goes on saying so when the alert over a dialog leaves before it', () => {
        const view = render(<Window asking open />);

        view.rerender(<Window asking={false} open />);
        expect(veiled()).toBe(true);

        view.unmount();
        expect(veiled()).toBe(false);
    });
});
