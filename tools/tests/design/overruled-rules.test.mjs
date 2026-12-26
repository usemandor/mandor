import { describe, expect, it } from 'vitest';

import { overruledRuleProblems } from '../../design/overruled-rules.mjs';
import { sourceFiles } from '../../design/source-files.mjs';

const INDEX = {
    path: 'packages/ui/src/styles/index.css',
    text: "@import './runtime.css' layer(components);\n@import './focus.css';",
};

function sheet(text, name = 'runtime') {
    return { path: `packages/ui/src/styles/${name}.css`, text };
}

function component(jsx) {
    return { path: 'packages/ui/src/components/Row.tsx', text: `return ${jsx};` };
}

function problemsOf(css, jsx) {
    return overruledRuleProblems([INDEX, sheet(css), component(jsx)]);
}

const ROW = '<div className="flex gap-gap-group" data-part="row" />';

/** The utilities come in a later layer: against one, no weight of a selector is enough. */
describe('the rule a utility of the element always wins over', () => {
    it('reports what the sheet varies and the element already fixes', () => {
        const [problem, ...rest] = problemsOf(
            "[data-part='panel'] [data-part='row'] { gap: 0; color: red; }",
            ROW,
        );

        expect(rest).toEqual([]);
        expect(problem).toContain('packages/ui/src/components/Row.tsx');
        expect(problem).toContain('`gap-gap-group`');
        expect(problem).toContain("`[data-part='panel'] [data-part='row']`");
    });

    it.each([
        ['padding-block: 10px', 'py-pad-control'],
        ['padding-inline-start: 0', 'px-pad-control'],
        ['inset: 0; min-width: 64px', 'min-w-0'],
        ['font-size: var(--mandor-text-sm-size)', 'text-xs'],
        ['background: var(--surface-selected)', 'bg-transparent'],
        ['align-items: center', 'items-start'],
    ])('knows that `%s` is what `%s` sets', (declared, utility) => {
        const jsx = `<div className={cn('flex ${utility}', className)} data-part="row" />`;

        expect(problemsOf(`[data-part='row']:hover { ${declared}; }`, jsx)).toHaveLength(1);
    });

    it('leaves alone what the element sets and the rule does not', () => {
        expect(problemsOf("[data-part='row'] { align-items: center; }", ROW)).toEqual([]);
        expect(problemsOf("[data-part='row'] { gap: 0 !important; }", ROW)).toEqual([]);
    });

    it('leaves alone what the element takes only at times', () => {
        const jsx = `<div className={cn('flex', level === undefined && 'ps-pad-panel')} data-part="row" />`;

        expect(problemsOf("[data-part='row'][data-level] { padding: 0; }", jsx)).toEqual([]);
    });

    it('reads which element a rule paints, not the ones around it nor its drawn pieces', () => {
        const css = [
            "[data-part='row'] > [data-part='name'] { gap: 0; }",
            "[data-part='name']:has(> [data-part='row']) { gap: 0; }",
            "[data-part='name']:not([data-part='row']) { gap: 0; }",
            "[data-part='row']::before { gap: 0; }",
            "/* [data-part='row'] { gap: 0; } */",
        ].join('\n');

        expect(problemsOf(css, ROW)).toEqual([]);
        expect(
            problemsOf(":is([data-part='name'], [data-part='row']) { gap: 0; }", ROW),
        ).toHaveLength(1);
    });

    it('leaves alone the sheets no layer holds: those win over the utilities', () => {
        const css = "[data-part='row'] { gap: 0; }";

        expect(overruledRuleProblems([INDEX, sheet(css, 'focus'), component(ROW)])).toEqual([]);
    });

    it('holds over every source of the repo', async () => {
        expect(overruledRuleProblems(await sourceFiles())).toEqual([]);
    });
});
