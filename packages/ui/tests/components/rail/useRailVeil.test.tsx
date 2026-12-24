import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { EditorRail, EditorRailButton } from '../../../src/index.js';
import { byPart } from '../../../src/testing/by-part.js';

function drawRail() {
    return render(
        <EditorRail label="Actions">
            <EditorRailButton icon="format" label="Format" />
            <EditorRailButton icon="generate" label="Generate" />
        </EditorRail>,
    );
}

/** jsdom lays nothing out: each button is told where it stands. */
function standAt(name: string, top: number) {
    const button = screen.getByRole('button', { name });

    Object.defineProperty(button, 'offsetTop', { configurable: true, value: top });

    return button;
}

describe('the veil that follows the pointer in a rail', () => {
    it('is hidden from a reader and off until the pointer is on a button', () => {
        drawRail();

        const veil = byPart('editor-rail-veil');

        expect(veil).toHaveAttribute('aria-hidden', 'true');
        expect(veil).not.toHaveAttribute('data-on');
    });

    it('lands under the button the pointer enters, without travelling to it', () => {
        drawRail();

        const generate = standAt('Generate', 36);
        const veil = byPart('editor-rail-veil');

        fireEvent.pointerOver(generate);

        expect(veil).toHaveAttribute('data-on');
        expect(veil).toHaveAttribute('data-y', '36px');
        expect(veil).not.toHaveAttribute('data-instant');
    });

    it('travels from one button to the next when it is already on', () => {
        drawRail();

        const format = standAt('Format', 4);
        const generate = standAt('Generate', 40);
        const veil = byPart('editor-rail-veil');

        fireEvent.pointerOver(format);
        expect(veil).toHaveAttribute('data-y', '4px');

        fireEvent.pointerOver(generate);

        expect(veil).toHaveAttribute('data-y', '40px');
        expect(veil).toHaveAttribute('data-on');
    });

    it('goes off when the pointer leaves the rail', () => {
        drawRail();

        fireEvent.pointerOver(standAt('Format', 4));
        fireEvent.pointerLeave(screen.getByRole('toolbar'));

        expect(byPart('editor-rail-veil')).not.toHaveAttribute('data-on');
    });

    it('ignores what is not a button: the gap and the rule keep the veil where it was', () => {
        drawRail();

        const veil = byPart('editor-rail-veil');

        fireEvent.pointerOver(standAt('Format', 4));
        fireEvent.pointerOver(screen.getByRole('toolbar'));

        expect(veil).toHaveAttribute('data-y', '4px');
    });

    it('goes off over a button that is off: nothing there answers the pointer', () => {
        render(
            <EditorRail label="Actions">
                <EditorRailButton icon="format" label="Format" />
                <EditorRailButton icon="generate" label="Generate" off="Write a schema first" />
            </EditorRail>,
        );

        const veil = byPart('editor-rail-veil');

        fireEvent.pointerOver(standAt('Format', 4));
        fireEvent.pointerOver(standAt('Generate', 40));

        expect(veil).not.toHaveAttribute('data-on');
    });
});
