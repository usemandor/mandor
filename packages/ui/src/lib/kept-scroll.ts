import { boxAt, scrollPathOf } from './scroll-path.js';

/** Where a box that scrolls stood, by the path to it from the box that holds its view. */
export type ScrollPlaces = Map<string, { left: number; top: number }>;

/** A place still to be found again, and the frames its box has stood at it. */
type Sought = { held: number; left: number; top: number };

/** Marks the box that files the scroll of what it holds, so one around it leaves those to it. */
const KEEPER = 'data-keeps-scroll';

/** A field moves with its caret, and the code editor remembers a view of its own. */
const OWN_SCROLL = 'input, textarea, [contenteditable], .monaco-editor';

/** What a reader does to move: from then on, where a box stands is theirs. */
const READER_MOVES = ['keydown', 'pointerdown', 'touchstart', 'wheel'];

/** How many frames a view is given to draw what it held. */
const FRAMES = 60;

/**
 * How many frames a box has to stay put to be done. More than one: a list that attaches to its
 * scroller a render later takes it back to the start.
 */
const SETTLED = 5;

function isKeptBy(root: Element, box: Element): boolean {
    return box.closest(`[${KEEPER}]`) === root && box.closest(OWN_SCROLL) === null;
}

function file(places: ScrollPlaces, path: string, box: Element): void {
    const { scrollLeft: left, scrollTop: top } = box;

    if (left === 0 && top === 0) {
        places.delete(path);

        return;
    }

    places.set(path, { left, top });
}

/** Within a pixel: a scaled screen rounds what is written. */
function standsAt(box: Element, { left, top }: Sought): boolean {
    return Math.abs(box.scrollTop - top) <= 1 && Math.abs(box.scrollLeft - left) <= 1;
}

/** Puts a box back where it stood; `true` once there is nothing left to do for it. */
function isDone(box: Element, sought: Sought): boolean {
    if (standsAt(box, sought)) {
        sought.held += 1;

        return sought.held === SETTLED;
    }

    // Moved by somebody after it got there, as a reveal does: it is theirs.
    if (sought.held > 0 && (box.scrollTop !== 0 || box.scrollLeft !== 0)) {
        return true;
    }

    box.scrollTop = sought.top;
    box.scrollLeft = sought.left;
    sought.held = standsAt(box, sought) ? 1 : 0;

    return false;
}

/**
 * Tries each frame until every box sought is drawn and stays put: a list whose rows are counted
 * once laid out, or what is read from disk, is not tall enough on the first one.
 */
function seek(root: Element, sought: Map<string, Sought>, places: ScrollPlaces): () => void {
    let left = FRAMES;
    let frame = 0;

    function step(): void {
        for (const [path, place] of sought) {
            const box = boxAt(root, path);

            if (box !== null && isDone(box, place)) {
                sought.delete(path);
                file(places, path, box);
            }
        }

        left -= 1;

        if (left === 0) {
            sought.clear();
        }

        if (sought.size > 0) {
            frame = requestAnimationFrame(step);
        }
    }

    step();

    return () => {
        cancelAnimationFrame(frame);
    };
}

/**
 * Takes each box under `root` back to where `places` says it stood, and from then on files there
 * where the reader leaves it: written as it scrolls, since a view taken off the screen may be
 * out of the document before anybody can ask. Nothing is drawn again for it.
 */
export function keepScroll(root: Element, places: ScrollPlaces): () => void {
    const sought = new Map(
        [...places].map(([path, place]) => [path, { ...place, held: 0 }] as const),
    );

    function record({ target }: Event): void {
        if (!(target instanceof Element) || !isKeptBy(root, target)) {
            return;
        }

        const path = scrollPathOf(root, target);

        // A box still on its way shows what there is to show, not where the reader was.
        if (!sought.has(path)) {
            file(places, path, target);
        }
    }

    function letBe(): void {
        sought.clear();
    }

    root.setAttribute(KEEPER, '');
    root.addEventListener('scroll', record, true);

    for (const move of READER_MOVES) {
        root.addEventListener(move, letBe, { capture: true, passive: true });
    }

    const stop = seek(root, sought, places);

    return () => {
        stop();
        root.removeAttribute(KEEPER);
        root.removeEventListener('scroll', record, true);

        for (const move of READER_MOVES) {
            root.removeEventListener(move, letBe, true);
        }
    };
}
