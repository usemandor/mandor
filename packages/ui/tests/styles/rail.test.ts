import { describe, expect, it } from 'vitest';

import { cssOf } from './theme-values.js';

const MOTION = 'var(--rail-motion)';

/** Every declaration of the sheet, comments out, as `[property, value]`. */
function declarationsIn(css: string): [string, string][] {
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

    return [...bare.matchAll(/(?:^|[;{}\s])([a-z-]+)\s*:\s*([^;{}]+);/g)].map(
        ([, property = '', value = '']) => [property, value.replace(/\s+/g, ' ').trim()],
    );
}

const MOVING = new Set(['scale', 'transform', 'translate']);

/** A value that moves nothing, or only mirrors: a shape a window asking for less keeps. */
const AT_REST = /^(none|1|translate\(0, 0\)|scaleX\(-1\))$/;

const MOVING_TRANSITIONS = /^(inset-block-start|scale|transform|translate)\b/;

describe('the sheet of the rail', () => {
    it('measures by the width of the panel, in steps of four and between 28 and 36', async () => {
        const css = await cssOf('rail.css');

        expect(css).toContain('container-type: inline-size');
        expect(css).toContain('round(clamp(28px, 14px + 5cqi, 36px), 4px)');
    });

    it('is loaded with the components', async () => {
        expect(await cssOf('index.css')).toContain("@import './rail.css' layer(components);");
    });

    it('draws no line that closes the column: a lead with nothing after it', async () => {
        const css = await cssOf('rail.css');

        expect(css).toMatch(/\[data-part='editor-rail-rule'\]:last-child\s*\{\s*display:\s*none;/);
    });

    it('gets every gap from the flex, never from a margin', async () => {
        const css = await cssOf('rail.css');

        expect(declarationsIn(css).filter(([property]) => property.startsWith('margin'))).toEqual(
            [],
        );
    });
});

describe('the motion of the rail when a window asks for less', () => {
    it('zeroes the one multiplier, by the reader and by the system', async () => {
        const css = await cssOf('rail.css');

        expect(css).toContain(":root[data-motion='reduced'] {\n    --rail-motion: 0;");
        expect(css).toContain(
            "@media (prefers-reduced-motion: reduce) {\n    :root:not([data-motion='full']) {\n        --rail-motion: 0;",
        );
    });

    it('leaves no transform that moves once the multiplier is zero', async () => {
        const css = await cssOf('rail.css');
        const moving = declarationsIn(css).filter(
            ([property, value]) =>
                MOVING.has(property) && !value.includes(MOTION) && !AT_REST.test(value),
        );

        expect(moving).toEqual([]);
    });

    it('leaves no transition of a transform or a position that still takes time', async () => {
        const css = await cssOf('rail.css');
        const slow = declarationsIn(css)
            .filter(([property]) => property === 'transition')
            .flatMap(([, value]) => value.split(/,\s*(?![^(]*\))/))
            .map((item) => item.trim())
            .filter((item) => MOVING_TRANSITIONS.test(item) && !item.includes(MOTION));

        expect(slow).toEqual([]);
    });

    it('takes the time out of the transition a press overrides, too', async () => {
        const css = await cssOf('rail.css');
        const durations = declarationsIn(css)
            .filter(([property]) => property === 'transition-duration')
            .map(([, value]) => value.split(',')[0] ?? '');

        expect(durations.length).toBeGreaterThan(0);
        expect(durations.filter((each) => !each.includes(MOTION))).toEqual([]);
    });

    /** Turned about any other point, the leaf leaves the canvas and is cut. */
    it('turns the leaf of the book about its spine, in the middle of the canvas', async () => {
        const css = await cssOf('rail.css');

        expect(css).toMatch(
            /\[data-icon='docs'\] \[data-part='icon'\] path:nth-of-type\(3\)\s*\{[^}]*transform-origin: 8px 8px;/,
        );
    });

    it('hides the lines of the page the leaf covers once the book is open', async () => {
        const css = await cssOf('rail.css');

        expect(css).toMatch(
            /\[data-icon='docs'\]\[aria-pressed='true'\] \[data-part='icon'\] path:nth-of-type\(4\)\s*\{\s*opacity: 0;/,
        );
    });

    /** The cards of the kinds a body can take: columns of 104, three at most, cards of 76 by 10. */
    it('draws the cards of a body in columns of 104 pixels, three at most, 76 high', async () => {
        const css = await cssOf('rail.css');
        const declarations = declarationsIn(css);

        expect(declarations).toContainEqual(['grid-template-columns', 'repeat(auto-fit, 104px)']);
        expect(declarations).toContainEqual(['height', '76px']);
        expect(declarations).toContainEqual(['gap', '9px']);
        expect(css).toContain('328px');
        expect(css).toContain('1px solid var(--border-subtle)');
    });
});
