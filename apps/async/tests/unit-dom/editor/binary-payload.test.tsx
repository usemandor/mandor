import type { BinaryEncoding, MessagePayloadType } from '@mandor/schema';
import { EditorRail } from '@mandor/ui';
import { byPart } from '@mandor/ui/testing';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { BinaryEncodingPalette } from '../../../src/renderer/editor/BinaryEncodingPalette.js';
import { BinaryPayloadNote } from '../../../src/renderer/editor/BinaryPayloadNote.js';
import { AppProviders } from '../support/app-providers.js';

function Written({ payload, type }: { payload: string; type: MessagePayloadType }) {
    const [encoding, setEncoding] = useState<BinaryEncoding | undefined>();

    return (
        <>
            <EditorRail label="Editor actions">
                <BinaryEncodingPalette
                    encoding={encoding}
                    onValueChange={setEncoding}
                    payloadType={type}
                />
            </EditorRail>
            <BinaryPayloadNote encoding={encoding} payload={payload} payloadType={type} />
        </>
    );
}

function draw(payload: string, type: MessagePayloadType = 'binary'): void {
    render(<Written payload={payload} type={type} />, { wrapper: AppProviders });
}

async function pick(name: string): Promise<void> {
    fireEvent.keyDown(screen.getByRole('button', { name: 'Binary written as' }), { key: 'Enter' });
    fireEvent.click(await screen.findByRole('menuitemradio', { name }));
}

function note(): Element | null {
    return document.querySelector('[data-part="binary-note"]');
}

afterEach(() => {
    cleanup();
});

describe('how a binary payload is written', () => {
    it('is text until said otherwise, and says when the chosen writing cannot be read', async () => {
        draw('not hex!');

        expect(note()).toBeNull();

        await pick('Hex');

        expect(byPart('binary-note')).toHaveTextContent('This is not hex, so it will not be sent.');

        await pick('Base64');

        expect(byPart('binary-note')).toHaveTextContent('This is not Base64');
    });

    it('judges a payload that names variables only once they are resolved', async () => {
        draw('{{bytes}}');
        await pick('Hex');

        expect(note()).toBeNull();
    });

    it('is not asked of any other type', () => {
        draw('hola', 'text');

        expect(screen.queryByRole('button', { name: 'Binary written as' })).toBeNull();
    });
});
