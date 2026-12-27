import { MessagesProvider } from '@mandor/i18n';
import type { AuthConfig } from '@mandor/schema';
import { ToastProvider, TooltipProvider } from '@mandor/ui';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AuthEditor } from '../src/index.js';

function Wrapper({ children }: { children: ReactNode }) {
    return (
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>
                <ToastProvider messages={{ close: 'Close', label: 'Notice', region: 'Notices' }}>
                    {children}
                </ToastProvider>
            </TooltipProvider>
        </MessagesProvider>
    );
}

type LevelProps = {
    level: string;
    onChange: (auth: AuthConfig | undefined) => void;
    value: AuthConfig;
};

/** A level as a caller holds it: what the editor answers is what the level carries next. */
function Level({ level, onChange, value }: LevelProps) {
    const [auth, setAuth] = useState<AuthConfig | undefined>(value);

    return (
        <AuthEditor
            environment={undefined}
            environmentId={null}
            inheritable
            level={level}
            onChange={(next) => {
                onChange(next);
                setAuth(next);
            }}
            onVariablesChange={() => undefined}
            parentPath={null}
            placements={['header', 'query']}
            value={auth}
        />
    );
}

async function pick(name: string): Promise<void> {
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Type' }), { key: 'ArrowDown' });
    fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name }));
}

const BEARER: AuthConfig = { type: 'bearer', token: 'abc123', prefix: 'Token' };

afterEach(cleanup);

describe('what was written under each type of auth (useAuthAsides)', () => {
    it('comes back when the reader picks the type again', async () => {
        const onChange = vi.fn();

        render(<Level level="a" onChange={onChange} value={BEARER} />, { wrapper: Wrapper });

        await pick('Basic');
        await pick('Bearer');

        expect(onChange).toHaveBeenLastCalledWith(BEARER);
    });

    it('comes back after going through inherit and through no auth', async () => {
        const onChange = vi.fn();

        render(<Level level="a" onChange={onChange} value={BEARER} />, { wrapper: Wrapper });

        await pick('Inherit');
        await pick('No auth');
        await pick('Bearer');

        expect(onChange).toHaveBeenLastCalledWith(BEARER);
    });

    /** A password typed on one level never turns up on another. */
    it('stays with its level: another one starts empty', async () => {
        const onChange = vi.fn();
        const { rerender } = render(<Level level="a" onChange={onChange} value={BEARER} />, {
            wrapper: Wrapper,
        });

        await pick('Basic');
        rerender(<Level level="b" onChange={onChange} value={BEARER} />);
        await pick('Bearer');

        expect(onChange).toHaveBeenLastCalledWith({ type: 'bearer', token: '' });
    });
});
