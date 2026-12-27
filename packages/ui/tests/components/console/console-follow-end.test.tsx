import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ConsoleEntries } from '../../../src/components/console/ConsoleEntries.js';
import type { ConsoleEntry } from '../../../src/components/console/console-entry.js';
import { scaleTokenValues } from '../../../src/styles/token-scale-values.js';

const ROW = Number.parseFloat(scaleTokenValues['mandor-height-row']);

/** What a scroller jsdom never laid out is worth to the window: a screenful of twenty rows. */
const SHOWN = ROW * 20;

/** How tall a drawn line measures: one row of the scale, unless a test wraps them onto two. */
let lineHeight = ROW;

/** The console as tall as the window says the whole of it stands. */
function heightOf(box: Element): number {
    const lines = box.querySelector('[data-part="console-entries-viewport"]');

    return Number.parseFloat(lines?.getAttribute('data-total-size') ?? '0');
}

/**
 * jsdom lays nothing out: the scroll lands where it is asked to, inside the console, and says so
 * after the frame that asked, as a browser does.
 */
function scrollBoxTo(this: Element, options?: ScrollToOptions | number): void {
    const top = typeof options === 'number' ? options : (options?.top ?? 0);

    this.scrollTop = Math.max(0, Math.min(top, heightOf(this) - SHOWN));
    queueMicrotask(() => {
        fireEvent.scroll(this);
    });
}

beforeEach(() => {
    lineHeight = ROW;
    Object.defineProperty(Element.prototype, 'scrollTo', {
        configurable: true,
        value: scrollBoxTo,
    });
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(function (this: Element) {
        return heightOf(this);
    });
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(SHOWN);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: Element,
    ) {
        const height = this.matches('[data-part="console-entry"]') ? lineHeight : 0;

        return DOMRect.fromRect({ height, width: 0 });
    });
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    Reflect.deleteProperty(Element.prototype, 'scrollTo');
});

function entriesOf(count: number): ConsoleEntry[] {
    return Array.from({ length: count }, (_, index) => ({
        key: `entry-${String(index)}`,
        at: 0,
        level: 'log',
        text: `line ${String(index)}`,
    }));
}

function consoleOf(count: number) {
    return (
        <ConsoleEntries
            empty="Nothing here."
            entries={entriesOf(count)}
            label="Lines"
            showTimestamps={false}
        />
    );
}

/** The reader moves the console to `top`, as a wheel or the scrollbar would. */
function readerScrollsTo(top: number): void {
    const box = document.querySelector('[data-part="console-entries"]');

    if (box === null) {
        throw new Error('the console is not drawn');
    }

    box.scrollTop = top;
    fireEvent.scroll(box);
}

describe('a console keeps to its last line (ConsoleEntries)', () => {
    it('opens on its last line, with the first ones out of the DOM', async () => {
        render(consoleOf(60));

        expect(await screen.findByText('line 59')).toBeInTheDocument();
        expect(screen.queryByText('line 0')).toBeNull();
    });

    it('follows the lines that arrive while the reader stays at the end', async () => {
        const { rerender } = render(consoleOf(60));

        await screen.findByText('line 59');
        rerender(consoleOf(61));

        expect(await screen.findByText('line 60')).toBeInTheDocument();
    });

    it('stays where the reader scrolled up to when lines arrive', async () => {
        const { rerender } = render(consoleOf(60));

        await screen.findByText('line 59');
        readerScrollsTo(0);
        rerender(consoleOf(61));

        expect(await screen.findByText('line 0')).toBeInTheDocument();
        expect(screen.queryByText('line 60')).toBeNull();
    });

    /** Each line is counted one row tall and measured once drawn: a wrapped one grows the console. */
    it('keeps to the last line when the lines it drew stand taller than counted', async () => {
        lineHeight = ROW * 2;

        render(consoleOf(60));

        expect(await screen.findByText('line 59')).toBeInTheDocument();
    });
});
