/** What tells a box apart from its siblings: the part it is, or else its tag. */
function nameOf(box: Element): string {
    return box.getAttribute('data-part') ?? box.tagName;
}

function namedLike(boxes: HTMLCollection, name: string): Element[] {
    return [...boxes].filter((box) => nameOf(box) === name);
}

function stepOf(box: Element, parent: Element): string {
    const name = nameOf(box);

    return `${name}:${String(namedLike(parent.children, name).indexOf(box))}`;
}

function childAt(box: Element, step: string): Element | null {
    const [name = '', nth] = step.split(':');

    return namedLike(box.children, name)[Number(nth)] ?? null;
}

/**
 * The way from a box down to one it holds, one step per level, as it can be walked again once
 * what is between them is drawn anew. Empty for the box itself.
 */
export function scrollPathOf(root: Element, box: Element): string {
    const steps: string[] = [];
    let at = box;

    while (at !== root && at.parentElement !== null) {
        steps.unshift(stepOf(at, at.parentElement));
        at = at.parentElement;
    }

    return steps.join('/');
}

/** The box a path leads to, or `null` while it is not drawn. */
export function boxAt(root: Element, path: string): Element | null {
    let box: Element | null = root;

    for (const step of path === '' ? [] : path.split('/')) {
        box = box === null ? null : childAt(box, step);
    }

    return box;
}
