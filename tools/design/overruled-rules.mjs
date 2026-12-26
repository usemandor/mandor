/**
 * The sheets in `layer(components)` lose to every utility of Tailwind, however much their
 * selectors weigh: the layer of the utilities comes after. So a rule that sets what its element
 * already sets with a utility of its own paints nothing, and stays in the sheet looking like it
 * decides something. What a sheet varies, the sheet declares, its usual value included.
 */

import { openingTags } from './jsx-tags.mjs';

const PADDING = ['padding-block-start', 'padding-block-end', 'padding-start', 'padding-end'];
const MARGIN = ['margin-block-start', 'margin-block-end', 'margin-start', 'margin-end'];
const GAP = ['row-gap', 'column-gap'];
const TYPE = ['font-size', 'line-height'];

/** The properties a shorthand sets, and the ones with another name for the same side. */
const LONGHANDS = {
    background: ['background-color'],
    gap: GAP,
    margin: MARGIN,
    'margin-block': MARGIN.slice(0, 2),
    'margin-inline': MARGIN.slice(2),
    'margin-inline-end': ['margin-end'],
    'margin-inline-start': ['margin-start'],
    padding: PADDING,
    'padding-block': PADDING.slice(0, 2),
    'padding-inline': PADDING.slice(2),
    'padding-inline-end': ['padding-end'],
    'padding-inline-start': ['padding-start'],
};

/** What a utility sets, by its name without the value. The first that matches is the one. */
const UTILITIES = [
    [/^text-(?:3xs|2xs|xs|sm|md|lg|xl|2xl|code)$/, TYPE],
    [/^text-(?!start$|center$|end$|nowrap$|ellipsis$)/, ['color']],
    [/^bg-/, ['background-color']],
    [/^gap-x-/, ['column-gap']],
    [/^gap-y-/, ['row-gap']],
    [/^gap-/, GAP],
    [/^p-/, PADDING],
    [/^px-/, PADDING.slice(2)],
    [/^py-/, PADDING.slice(0, 2)],
    [/^pt-/, ['padding-block-start']],
    [/^pb-/, ['padding-block-end']],
    [/^ps-/, ['padding-start']],
    [/^pe-/, ['padding-end']],
    [/^m-/, MARGIN],
    [/^mx-/, MARGIN.slice(2)],
    [/^my-/, MARGIN.slice(0, 2)],
    [/^min-w-/, ['min-width']],
    [/^min-h-/, ['min-height']],
    [/^max-w-/, ['max-width']],
    [/^max-h-/, ['max-height']],
    [/^w-/, ['width']],
    [/^h-/, ['height']],
    [/^size-/, ['width', 'height']],
    [/^items-/, ['align-items']],
    [/^self-/, ['align-self']],
    [/^justify-(?!items-|self-)/, ['justify-content']],
    [/^grid-cols-/, ['grid-template-columns']],
    [/^rounded-/, ['border-radius']],
    [/^font-(?:normal|medium|semibold|bold)$/, ['font-weight']],
    [/^(?:static|relative|absolute|fixed|sticky)$/, ['position']],
];

/** The pieces of a text cut at the characters given, leaving what sits inside brackets whole. */
function cutAt(text, characters) {
    const pieces = [''];
    let depth = 0;

    for (const character of text) {
        depth += Number('([{'.includes(character)) - Number(')]}'.includes(character));

        if (depth === 0 && characters.includes(character)) {
            pieces.push('');
        } else {
            pieces[pieces.length - 1] += character;
        }
    }

    return pieces.map((piece) => piece.trim()).filter((piece) => piece !== '');
}

/** The parts a selector paints: the ones its last element is, not the ones around or inside it. */
function partsPainted(selector) {
    const subject = cutAt(selector, ' >+~').at(-1) ?? '';

    if (subject.includes('::')) {
        return [];
    }

    const itself = subject.replaceAll(/:(?:has|not)\((?:[^()]|\([^()]*\))*\)/g, '');

    return [...itself.matchAll(/\[data-part='([^']+)'\]/g)].map((match) => match[1]);
}

function propertiesOf(body) {
    const declared = [...body.matchAll(/(?:^|;)\s*([a-z-]+)\s*:([^;]*)/g)];

    return declared
        .filter(([, , value]) => !value.includes('!important'))
        .flatMap(([, property]) => LONGHANDS[property] ?? [property]);
}

/** Every rule of the sheets of the layer, one entry per part it paints. */
function layeredRules(files) {
    const index = files.find((file) => file.path.endsWith('/styles/index.css'))?.text ?? '';
    const names = [...index.matchAll(/@import '\.(\/[\w-]+\.css)' layer\(components\)/g)];
    const sheets = files.filter((file) => names.some(([, name]) => file.path.endsWith(name)));

    return sheets.flatMap((sheet) => {
        const bare = sheet.text.replaceAll(/\/\*[\s\S]*?\*\//g, '');

        return [...bare.matchAll(/([^{};]+)\{([^{}]*)\}/g)].flatMap(([, selectors, body]) =>
            cutAt(selectors, ',').flatMap((selector) =>
                partsPainted(selector).map((part) => ({
                    part,
                    properties: propertiesOf(body),
                    selector: selector.replaceAll(/\s+/g, ' '),
                })),
            ),
        );
    });
}

/** The utilities the element always carries: what it takes only at times may be on purpose. */
function utilitiesOf(tag) {
    const [, plain, joined] = /\bclassName=(?:"([^"]*)"|\{cn\(([\s\S]*?)\)\})/.exec(tag) ?? [];
    const always = cutAt(joined ?? '', ',').flatMap(
        (piece) => /^'([^']*)'$/.exec(piece)?.[1] ?? [],
    );

    return [plain ?? '', ...always].join(' ').split(/\s+/);
}

function overruledIn(path, tag, rules) {
    const [, part] = /\bdata-part="([^"]+)"/.exec(tag) ?? [];
    const own = rules.filter((rule) => rule.part === part);

    return utilitiesOf(tag).flatMap((utility) => {
        const sets = UTILITIES.find(([name]) => name.test(utility))?.[1] ?? [];

        return own
            .filter((rule) => rule.properties.some((property) => sets.includes(property)))
            .map(
                (rule) =>
                    `${path}: \`${utility}\` always wins over \`${rule.selector}\`, so what that ` +
                    'rule sets never shows. Declare the usual value in the sheet too, and take ' +
                    'the utility away.',
            );
    });
}

/** @param {readonly {path: string, text: string}[]} files */
export function overruledRuleProblems(files) {
    const rules = layeredRules(files);
    const components = files.filter((file) => file.path.endsWith('.tsx'));

    return components.flatMap((file) =>
        openingTags(file.text).flatMap((tag) => overruledIn(file.path, tag.text, rules)),
    );
}
