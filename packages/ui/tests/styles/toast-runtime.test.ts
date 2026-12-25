import { describe, expect, it } from 'vitest';

import { cssOf } from './theme-values.js';

/** The declarations of the last rule whose selector list ends with exactly this selector. */
function ruleFor(css: string, selector: string): string {
    const at = css.lastIndexOf(`${selector} {`);

    return at === -1 ? '' : (/{([^}]*)}/.exec(css.slice(at))?.[1] ?? '');
}

const VIEWPORT = "[data-part='toast-viewport']";
const TOAST = "[data-part='toast']";

/**
 * Notices float in the corner the reader picked: a plain column, the newest on the side of the
 * corner, clear of the title bar and the status line. Each fades in from its side edge and fades
 * out; asking for less motion takes the travel and keeps the fade.
 */
describe('where the notices float', () => {
    it('stands them in a column, a control gap apart and as wide as the scale says', async () => {
        const rule = ruleFor(await cssOf('runtime.css'), VIEWPORT);

        expect(rule).toContain('flex-direction: column;');
        expect(rule).toContain('gap: var(--mandor-gap-control)');
        expect(rule).toContain('inline-size: var(--mandor-width-toast)');
        expect(rule).toContain('max-inline-size: calc(100vw - 2 * var(--mandor-corner-gap))');
    });

    it.each([
        ['bottom', 'bottom: calc(var(--mandor-height-statusbar) + var(--mandor-corner-gap));'],
        [
            'top',
            'top: calc( var(--mandor-height-titlebar) + var(--mandor-height-strip) + var(--mandor-gap-control) );',
        ],
    ])(
        'keeps the %s corners inside the panel, clear of the bars',
        async (position, declaration) => {
            const runtime = await cssOf('runtime.css');
            const rule = ruleFor(runtime, `${VIEWPORT}[data-position^='${position}']`);

            expect(rule.replaceAll(/\s+/gu, ' ')).toContain(declaration);
        },
    );

    /** On the line of the panel the border of a notice and the border of the panel ran into one. */
    it('stands what floats a control inside the gutter that parts the panel from the window', async () => {
        const runtime = await cssOf('runtime.css');

        expect(runtime).toContain(`[data-part='corner-stack'],\n${VIEWPORT} {`);
        expect(runtime).toContain(
            '--mandor-corner-gap: calc(var(--mandor-gap-gutter) + var(--mandor-gap-control));',
        );
        expect(ruleFor(runtime, "[data-part='corner-stack']")).toContain(
            'inset-inline-end: var(--mandor-corner-gap)',
        );
    });

    /** A side is a side of the screen: written from the right, each takes the other logical end. */
    it.each([
        ['left', 'right', 'inset-inline: var(--mandor-corner-gap) auto'],
        ['right', 'left', 'inset-inline: auto var(--mandor-corner-gap)'],
    ])('keeps the %s corners a gap from that edge', async (side, mirrored, declaration) => {
        const runtime = await cssOf('runtime.css');
        const mirror = `:root[dir='rtl'] ${VIEWPORT}[data-position$='${mirrored}']`;

        expect(runtime).toContain(`${VIEWPORT}[data-position$='${side}'],\n${mirror} {`);
        expect(ruleFor(runtime, mirror)).toContain(declaration);
    });

    it('puts the newest on top in a corner of the top', async () => {
        const runtime = await cssOf('runtime.css');

        expect(ruleFor(runtime, `${VIEWPORT}[data-position^='top']`)).toContain(
            'flex-direction: column-reverse',
        );
    });

    it('fades a notice in from its side edge, 8 px, and out in the time of an exit', async () => {
        const runtime = await cssOf('runtime.css');
        const scales = await cssOf('scales.css');

        expect(runtime).toContain(
            'transform: translateX(calc(var(--toast-edge) * var(--mandor-motion-shift)))',
        );
        expect(ruleFor(runtime, `${TOAST}[data-state='open']`)).toContain(
            'animation: mandor-toast-in',
        );
        expect(ruleFor(runtime, `${TOAST}[data-state='closed']`)).toContain(
            'mandor-toast-out var(--mandor-duration-exit)',
        );
        expect(scales).toContain('--mandor-motion-shift: 8px;');
        expect(scales).toContain('--mandor-duration-exit: 150ms;');
    });

    it('takes a notice along with the pointer that drags it, and back when let go too soon', async () => {
        const runtime = await cssOf('runtime.css');

        expect(ruleFor(runtime, `${TOAST}[data-swipe='move']`)).toContain(
            'translateX(var(--radix-toast-swipe-move-x))',
        );
        expect(ruleFor(runtime, `${TOAST}[data-swipe='cancel']`)).toContain(
            'transition: transform var(--mandor-duration-travel)',
        );
        expect(ruleFor(runtime, `${TOAST}[data-swipe='end']`)).toContain(
            'translateX(var(--radix-toast-swipe-end-x))',
        );
    });

    /** Above the cards, a notice covered the buttons of the dialog that was open. */
    it('gives the corner back to the notices while a dialog keeps the cards behind its veil', async () => {
        const runtime = await cssOf('runtime.css');
        const covered = `body:has(> [data-part='dialog-scrim']) ${VIEWPORT}[data-position='bottom-right']`;

        expect(ruleFor(runtime, covered)).toContain(
            'bottom: calc(var(--mandor-height-statusbar) + var(--mandor-corner-gap))',
        );
    });

    /** In a low window two cards covered the buttons of the tabs, and a notice over them the title. */
    it('stops the cards under the strip of the tabs, and lower while their side has notices', async () => {
        const runtime = await cssOf('runtime.css');
        const noticed = `body:has(${VIEWPORT}[data-position$='right'] > ${TOAST})\n    [data-part='corner-stack']`;
        const stack = ruleFor(runtime, "[data-part='corner-stack']").replaceAll(/\s+/gu, ' ');

        expect(stack).toContain('var(--mandor-height-titlebar) - var(--mandor-height-strip)');
        expect(stack).toContain('var(--mandor-corner-notices, 0px)');
        expect(ruleFor(runtime, noticed)).toContain(
            '--mandor-corner-notices: calc(4 * var(--mandor-height-header))',
        );
    });

    /** A notice of one line is as tall as a header: the air is what a control leaves of it. */
    it('stands a notice of one line as tall as a header', async () => {
        const runtime = await cssOf('runtime.css');

        expect(runtime).toContain(":is([data-part='toast'], [data-part='notice']) {");
        expect(runtime).toContain(
            '(var(--mandor-height-header) - var(--mandor-height-control-sm)) / 2 - 1px',
        );
    });
});
