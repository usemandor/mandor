/**
 * One stretch of a field's text, plain or carried by a variable. Plain stretches hold the
 * text around the tokens; toned ones hold the `{{name}}` exactly as the field stores it.
 */
type InputSegmentTone =
    /** Declared with a value: the field can resolve it. */
    | 'resolved'
    /** Declared, but its value is blank. */
    | 'empty'
    /** Nobody declared it. */
    | 'missing'
    /** A `{{` still open: the name is being written and nothing is promised yet. */
    | 'open'
    /** Declared and marked secret: the tone names it, never its value. */
    | 'secret';

export type InputSegment = {
    text: string;
    tone?: InputSegmentTone | undefined;
    /** The variable the stretch names, when the stretch is a token a pointer can land on. */
    name?: string | undefined;
    /** The path param the stretch names, in the url of a request that fills them. */
    param?: string | undefined;
    /** What a hover over the token may say before a richer surface opens. */
    title?: string | undefined;
};

/** The part name every token carries, so styles and hit-testing select by it. */
const VARIABLE_TOKEN_PART = 'variable-token';

/**
 * Fills a field's editable node from its segments: one text node per plain stretch, one
 * marked span per token. It replaces what the node held, so repainting the same field
 * twice never doubles a character, and it changes no text the caret could be standing in.
 * A node that already reads that way is left alone: the history of what was typed hangs from
 * its nodes, and a fresh copy of them would leave Ctrl+Z with nothing to step back.
 */
export function paintSegments(node: HTMLElement, segments: readonly InputSegment[]): void {
    const fill = document.createDocumentFragment();

    for (const segment of segments) {
        // An empty stretch adds no child at all: a cleared field stays childless, which is
        // what lets the placeholder paint on `:empty`.
        if (segment.text === '') {
            continue;
        }

        if (segment.tone === undefined) {
            fill.append(document.createTextNode(segment.text));

            continue;
        }

        fill.append(tokenOf(segment, segment.tone));
    }

    if (holdsAlready(node, fill)) {
        return;
    }

    node.replaceChildren(fill);
}

/** The token of a painted field that holds a caret, or has it at one of its two ends. */
export function tokenAt(node: HTMLElement, offset: number): HTMLElement | undefined {
    let from = 0;

    for (const child of node.childNodes) {
        const to = from + (child.textContent?.length ?? 0);

        if (child instanceof HTMLElement && offset >= from && offset <= to) {
            return child;
        }

        from = to;
    }

    return undefined;
}

/** The span a stretch with a tone is painted as, saying what it names. */
function tokenOf(segment: InputSegment, tone: InputSegmentTone): HTMLElement {
    const token = document.createElement('span');

    token.dataset['part'] = VARIABLE_TOKEN_PART;
    token.dataset['tone'] = tone;

    if (segment.name) {
        token.dataset['variable'] = segment.name;
    }

    if (segment.param !== undefined) {
        token.dataset['pathParam'] = segment.param;
    }

    if (segment.title !== undefined) {
        token.title = segment.title;
    }

    token.append(document.createTextNode(segment.text));

    return token;
}

function holdsAlready(node: HTMLElement, fill: DocumentFragment): boolean {
    const painted = Array.from(fill.childNodes);

    return (
        node.childNodes.length === painted.length &&
        painted.every((child, index) => node.childNodes[index]?.isEqualNode(child) === true)
    );
}
