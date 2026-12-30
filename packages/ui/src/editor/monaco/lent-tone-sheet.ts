import { lentRules, rgbOf, type Rgb } from '../lent-tone.js';
import { windowTheme } from '../window-theme.js';

/** The ground of an editor where the sheets say none, as in a window without them. */
const GROUNDS: Readonly<Record<'dark' | 'light', Rgb>> = {
    dark: [25, 25, 25],
    light: [255, 255, 255],
};

const held: { count: number; sheet?: HTMLStyleElement; watch?: MutationObserver } = { count: 0 };

function ground(): Rgb {
    const probe = document.body.appendChild(document.createElement('span'));

    probe.style.backgroundColor = 'var(--editor-ground, var(--surface-card))';
    const said = rgbOf(getComputedStyle(probe).backgroundColor);

    probe.remove();

    return said ?? GROUNDS[windowTheme().startsWith('dark') ? 'dark' : 'light'];
}

/** Written again only when the colours changed. */
function write(source: Element, sheet: HTMLStyleElement): void {
    const rules = lentRules(source.textContent, ground());

    if (sheet.textContent !== rules) {
        sheet.textContent = rules;
    }
}

function start(): void {
    const source = document.querySelector('style.monaco-colors');

    if (source === null) {
        return;
    }

    const sheet = document.head.appendChild(document.createElement('style'));

    sheet.dataset['part'] = 'lent-tone';
    write(source, sheet);
    held.sheet = sheet;
    held.watch = new MutationObserver(() => {
        write(source, sheet);
    });
    held.watch.observe(source, { characterData: true, childList: true, subtree: true });
}

function stop(): void {
    held.watch?.disconnect();
    held.sheet?.remove();
    delete held.watch;
    delete held.sheet;
}

/**
 * Keeps the colours of lent text following the theme of the editor while any lent block stands.
 * Hands back the way to let go, once.
 */
export function holdLentTone(): () => void {
    let holding = true;

    if (held.count === 0) {
        start();
    }

    held.count += 1;

    return () => {
        if (!holding) {
            return;
        }

        holding = false;
        held.count -= 1;

        if (held.count === 0) {
            stop();
        }
    };
}
