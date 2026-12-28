import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { keepScroll, type ScrollPlaces } from '../../src/lib/kept-scroll.js';

let frames: FrameRequestCallback[] = [];
let stops: (() => void)[] = [];

/** Runs what was left for the next frames, one frame at a time. */
function frame(count = 1): void {
    for (let run = 0; run < count; run += 1) {
        const due = frames;

        frames = [];

        for (const each of due) {
            each(0);
        }
    }
}

function boxIn(parent: Element, part: string): HTMLElement {
    const box = document.createElement('div');

    box.dataset['part'] = part;
    parent.append(box);

    return box;
}

/** A box as a browser has it: it cannot stand past the end of what it holds. */
function endingAt(box: HTMLElement, end: number): (next: number) => void {
    let last = end;
    let top = 0;

    Object.defineProperty(box, 'scrollTop', {
        configurable: true,
        get: () => top,
        set: (value: number) => {
            top = Math.min(value, last);
        },
    });

    return (next) => {
        last = next;
    };
}

function keeping(root: Element, places: ScrollPlaces): () => void {
    const stop = keepScroll(root, places);

    stops.push(stop);

    return stop;
}

function scrollTo(box: Element, top: number): void {
    box.scrollTop = top;
    box.dispatchEvent(new Event('scroll'));
}

/** A view with one box, left scrolled to `top` and drawn again. */
function leftAt(top: number): { places: ScrollPlaces; root: HTMLElement } {
    const places: ScrollPlaces = new Map();
    const root = document.createElement('div');

    const stop = keeping(root, places);

    scrollTo(boxIn(root, 'list'), top);
    stop();
    root.replaceChildren();

    return { places, root };
}

beforeEach(() => {
    vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((run) => frames.push(run));
    vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => {
        frames = [];
    });
});

afterEach(() => {
    for (const stop of stops) {
        stop();
    }

    frames = [];
    stops = [];
    vi.restoreAllMocks();
});

describe('keeping where the boxes of a view were scrolled to', () => {
    it('waits for a box that is drawn later, as what is read from disk is', () => {
        const { places, root } = leftAt(120);

        keeping(root, places);
        frame(3);

        const box = boxIn(root, 'list');

        frame();

        expect(box.scrollTop).toBe(120);
    });

    it('goes on while the box is not yet as tall as it was', () => {
        const { places, root } = leftAt(500);
        const box = boxIn(root, 'list');
        const grow = endingAt(box, 200);

        keeping(root, places);
        frame(3);
        scrollTo(box, 200);
        grow(900);
        frame();

        expect(box.scrollTop).toBe(500);
    });

    /** A list attaches to its scroller a render after it is drawn, and takes it to the start. */
    it('puts a box back again when it is taken to the start', () => {
        const { places, root } = leftAt(120);
        const box = boxIn(root, 'list');

        keeping(root, places);
        frame();
        box.scrollTop = 0;
        frame();

        expect(box.scrollTop).toBe(120);
    });

    it('leaves a box where something else took it after it got there', () => {
        const { places, root } = leftAt(120);
        const box = boxIn(root, 'list');

        keeping(root, places);
        scrollTo(box, 640);
        frame(3);

        expect(box.scrollTop).toBe(640);
        expect([...places.values()]).toEqual([{ left: 0, top: 640 }]);
    });

    it('gives way to a reader who moves first', () => {
        const { places, root } = leftAt(120);

        keeping(root, places);
        root.dispatchEvent(new Event('wheel'));

        const box = boxIn(root, 'list');

        frame(3);

        expect(box.scrollTop).toBe(0);
    });

    it('stops looking for a box that never comes back', () => {
        const { places, root } = leftAt(120);

        keeping(root, places);
        frame(100);

        expect(frames).toEqual([]);
    });

    it('forgets a box the reader took back to the start', () => {
        const places: ScrollPlaces = new Map();
        const root = document.createElement('div');
        const box = boxIn(root, 'list');

        keeping(root, places);
        scrollTo(box, 90);
        scrollTo(box, 0);

        expect(places.size).toBe(0);
    });

    it('leaves fields and the code editor to their own memory', () => {
        const places: ScrollPlaces = new Map();
        const root = document.createElement('div');
        const editor = boxIn(root, 'code');
        const field = document.createElement('textarea');

        editor.className = 'monaco-editor';
        root.append(field);
        keeping(root, places);
        scrollTo(boxIn(editor, 'lines'), 40);
        scrollTo(field, 40);

        expect(places.size).toBe(0);
    });

    it('leaves what a view inside it keeps to that one', () => {
        const around: ScrollPlaces = new Map();
        const within: ScrollPlaces = new Map();
        const root = document.createElement('div');
        const section = boxIn(root, 'tabs-section');

        keeping(section, within);
        keeping(root, around);
        scrollTo(boxIn(section, 'list'), 40);
        scrollTo(section, 25);

        expect(around.size).toBe(0);
        expect(within.size).toBe(2);
    });
});
