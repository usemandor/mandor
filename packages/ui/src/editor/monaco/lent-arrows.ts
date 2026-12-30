import { ThemeIcon } from 'monaco-editor/base/common/themables.js';
import {
    foldingCollapsedIcon,
    foldingExpandedIcon,
} from 'monaco-editor/editor/contrib/folding/browser/foldingDecorations.js';
import { editor, type IDisposable } from 'monaco-editor/editor/editor.api.js';

import type { EditorLentLabels } from '../editor-lent.js';
import type { LentToggle } from '../lent-rows.js';

/** One arrow of the margin, and where its line stands in the view; `null` out of it. */
export type LentArrow = LentToggle & { top: () => number | null };

export type LentArrows = IDisposable & {
    set: (arrows: readonly LentArrow[]) => void;
    /** Puts each arrow beside its line again, after the view or its lines moved. */
    place: () => void;
};

/**
 * The arrows that open and close what a line calls, in the column the folding of the editor uses.
 * Only those of a line in view are there.
 */
export function createLentArrows(
    shown: editor.ICodeEditor,
    labels: EditorLentLabels,
    onToggle: (arrow: LentToggle) => void,
): LentArrows {
    const node = document.createElement('div');
    const buttons = new Map<string, HTMLButtonElement>();
    const state: { arrows: readonly LentArrow[] } = { arrows: [] };
    const widget: editor.IOverlayWidget = {
        getDomNode: () => node,
        getId: () => 'mandor.lent-arrows',
        getPosition: () => null,
    };

    function buttonFor(key: string): HTMLButtonElement {
        const held = buttons.get(key);

        if (held !== undefined) {
            return held;
        }

        const button = document.createElement('button');

        button.type = 'button';
        // The caret stays in the text while the arrow is pressed.
        button.addEventListener('mousedown', (event) => {
            event.preventDefault();
        });
        button.addEventListener('click', () => {
            const arrow = state.arrows.find((each) => each.key === key);

            if (arrow !== undefined) {
                onToggle(arrow);
            }
        });
        buttons.set(key, button);
        node.append(button);

        return button;
    }

    function drop(key: string): void {
        buttons.get(key)?.remove();
        buttons.delete(key);
    }

    function put(arrow: LentArrow, left: number, lineHeight: number): void {
        const top = arrow.top();

        if (top === null) {
            drop(arrow.key);

            return;
        }

        const button = buttonFor(arrow.key);
        const glyph = ThemeIcon.asClassName(
            arrow.open ? foldingExpandedIcon : foldingCollapsedIcon,
        );
        const label = arrow.open ? labels.hide(arrow.name) : labels.show(arrow.name);

        button.className = `mandor-lent-arrow ${glyph}`;
        button.setAttribute('aria-label', label);
        button.setAttribute('aria-expanded', String(arrow.open));
        button.title = label;
        button.style.left = `${String(left)}px`;
        button.style.top = `${String(top)}px`;
        button.style.height = `${String(lineHeight)}px`;
    }

    function place(): void {
        const layout = shown.getLayoutInfo();
        const height = shown.getOption(editor.EditorOption.lineHeight);

        state.arrows.forEach((arrow) => {
            put(arrow, layout.decorationsLeft, height);
        });
    }

    node.className = 'mandor-lent-arrows';
    shown.addOverlayWidget(widget);

    return {
        dispose: () => {
            shown.removeOverlayWidget(widget);
            buttons.clear();
        },
        place,
        set: (arrows) => {
            state.arrows = arrows;
            const kept = new Set(arrows.map((arrow) => arrow.key));

            [...buttons.keys()].filter((key) => !kept.has(key)).forEach(drop);
            place();
        },
    };
}
