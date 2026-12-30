import { act } from 'react';

/** Where in the group a tab is let go, which is what decides between stacking it and splitting. */
export type DropSide = 'bottom' | 'center' | 'left' | 'right' | 'top';

/** The pixels the group is pretended to have, since nothing is laid out in a test. */
const SIDE = 400;

/** How far into the group is still its edge, kept well inside the fifth the view asks for. */
const EDGE = 20;

/** The frames the view defers its drag work by, flushed inside act so the window never
 * updates outside of it. */
const FRAMES = 3;

const POINTS: Record<DropSide, [number, number]> = {
    bottom: [SIDE / 2, SIDE - EDGE],
    center: [SIDE / 2, SIDE / 2],
    left: [EDGE, SIDE / 2],
    right: [SIDE - EDGE, SIDE / 2],
    top: [SIDE / 2, EDGE],
};

/** A drag held in the air over one element of the window. */
export type HeldDrag = {
    /** What the picture handed over to go under the pointer reads. */
    pictured: string;
    /** Whether the window marks a place to let go. */
    marked: boolean;
    /** Lets go where the drag is held. */
    release: () => Promise<void>;
};

/**
 * Lifts a tab, or whatever else the view lets be dragged, and holds it over an element, on the
 * side asked for, so a test reads what is marked before it lets go.
 *
 * The view reads the drag off the document — where the pointer is, and how big the thing under
 * it is — and a test document measures nothing, so the element is told what size to claim for the
 * length of the drag. What travels between the two ends is the view's own, and is never faked.
 * Each step runs inside act: the view answers the events with updates of its own, some of them a
 * frame later, and a test that let them land bare would see them fall outside of it.
 */
export async function holdDrag(
    source: Element,
    target: Element,
    side: DropSide = 'center',
): Promise<HeldDrag> {
    const [clientX, clientY] = POINTS[side];
    let image: Element | undefined;
    const transfer = dataTransfer((element) => {
        image = element;
    });
    const send = (to: Element, type: string) =>
        to.dispatchEvent(dragEvent(type, clientX, clientY, transfer));

    measured(target);
    act(() => {
        unstyled(source, () => send(source, 'dragstart'));
    });
    // Read now, as the browser takes its picture: the view throws the element away a turn later.
    const pictured = image?.textContent ?? '';

    await act(async () => {
        send(target, 'dragenter');
        send(target, 'dragover');
        await frames(FRAMES);
    });

    return {
        pictured,
        marked: document.querySelector('.dv-drop-target-selection') !== null,
        release: async () => {
            await act(async () => {
                send(target, 'drop');
                send(source, 'dragend');
                await frames(FRAMES);
            });
            ghostGone();
        },
    };
}

/**
 * Drags a tab onto a group the way a hand does, so a test moves one without knowing how the
 * view listens.
 */
export async function dragTabOnto(
    tab: Element,
    group: Element,
    side: DropSide = 'center',
): Promise<void> {
    const target = group.querySelector('.dv-content-container');

    if (!(target instanceof HTMLElement)) {
        throw new Error('the group has nothing to drop a tab onto');
    }

    const held = await holdDrag(tab, target, side);

    await held.release();
}

async function frames(count: number): Promise<void> {
    for (let left = 0; left < count; left += 1) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
    }
}

/** The view hangs a copy of the tab under the pointer and takes it away a frame later, which
 * is a frame no test waits for. */
function ghostGone(): void {
    for (const ghost of document.querySelectorAll('.dv-dragged')) {
        ghost.remove();
    }
}

/**
 * Lifts while the window reads no style off what is lifted. The view dresses the copy it hangs
 * under the pointer with every computed property of the tab, one write at a time, and a test
 * document rewrites the whole style on each: the cost is the square of the properties, and an
 * editor drawn earlier in the same window declares well over a thousand more. Nothing paints
 * that copy here.
 */
function unstyled(source: Element, lift: () => void): void {
    const own: unknown = Reflect.get(window, 'getComputedStyle');
    const read = window.getComputedStyle.bind(window);
    const none = document.createElement('div').style;

    window.getComputedStyle = (element, pseudo) =>
        element === source ? none : read(element, pseudo);

    try {
        lift();
    } finally {
        Reflect.set(window, 'getComputedStyle', own);
    }
}

/** The element claims a size and a place for as long as the drag lasts, and a test throws it away. */
function measured(target: Element): void {
    Object.defineProperty(target, 'offsetWidth', { value: SIDE, configurable: true });
    Object.defineProperty(target, 'offsetHeight', { value: SIDE, configurable: true });
    target.getBoundingClientRect = () => new DOMRect(0, 0, SIDE, SIDE);
}

function dragEvent(type: string, clientX: number, clientY: number, transfer: unknown): Event {
    const event = new Event(type, { bubbles: true, cancelable: true });

    return Object.assign(event, { clientX, clientY, dataTransfer: transfer });
}

/** What a drag carries between the two ends of it, as much of it as the view reaches for. */
function dataTransfer(pictured: (element: Element) => void) {
    const carried = new Map<string, string>();

    return {
        dropEffect: 'move',
        effectAllowed: 'move',
        items: { length: 0 },
        types: [] as string[],
        getData: (key: string) => carried.get(key) ?? '',
        setData: (key: string, value: string) => carried.set(key, value),
        setDragImage: pictured,
    };
}
