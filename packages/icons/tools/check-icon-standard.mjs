import { checkEnvelope } from './check-envelope.mjs';
import { measureIcon } from './measure-icon.mjs';
import { normalizeIconSvg } from './normalize-icon-svg.mjs';

const EXACT = 0.01;
const SIDES = [
    { from: 'from x', index: 0 },
    { from: 'from y', index: 1 },
    { from: 'to x', index: 2 },
    { from: 'to y', index: 3 },
];

function rounded(value) {
    return String(Math.round(value * 100) / 100);
}

function marginFaults({ box }) {
    return SIDES.filter(({ index }) =>
        index < 2 ? box[index] < 1 - EXACT : box[index] > 15 + EXACT,
    ).map(({ from, index }) => {
        const limit = index < 2 ? 'starts at 1' : 'ends at 15';

        return `ink ${from} ${rounded(box[index])}, the margin ${limit}`;
    });
}

function centreFaults({ box }) {
    return ['x', 'y']
        .map((axis, i) => ({ axis, centre: (box[i] + box[i + 2]) / 2 }))
        .filter(({ centre }) => Math.abs(centre - 8) > 0.5 + EXACT)
        .map(
            ({ axis, centre }) => `ink centred at ${axis} ${rounded(centre)}, more than 0.5 from 8`,
        );
}

function gridFaults({ offGrid }) {
    const edges = offGrid.map(({ axis, at }) => `straight edge at ${axis} ${rounded(at)}`);

    return [...new Set(edges)].map((edge) => `${edge}, off the whole pixel`);
}

function capFaults({ flatCaps }) {
    return flatCaps.map((at) => `square stroke end at ${at.map(rounded).join(',')}`);
}

function strokeFaults({ strokeWidth }) {
    if (Math.abs(strokeWidth - 1) <= 0.1 + EXACT) {
        return [];
    }

    return [`stroke ${rounded(strokeWidth)} px wide, expected 1 ± 0.1`];
}

// A drawing with a weight of its own, a brand or a filled shape, owes the box rules only.
const RULES = [
    { faultsOf: marginFaults, ofWeight: true },
    { faultsOf: centreFaults, ofWeight: true },
    { faultsOf: gridFaults, ofWeight: false },
    { faultsOf: capFaults, ofWeight: false },
    { faultsOf: strokeFaults, ofWeight: false },
];

/**
 * Holds a drawing that is not a Codicon to the standard Codicons keeps: its file, 1 px of margin,
 * centred, straight edges on whole pixels, rounded ends and a 1 px stroke. Fails naming the icon,
 * the rule and the number.
 */
export function checkIconStandard(name, svg, { ownWeight = false } = {}) {
    const measure = measureIcon(normalizeIconSvg(svg, name).paths);
    const rules = RULES.filter((rule) => !ownWeight || rule.ofWeight);
    const faults = [...checkEnvelope(svg), ...rules.flatMap((rule) => rule.faultsOf(measure))];

    if (faults.length > 0) {
        throw new Error(faults.map((fault) => `${name}: ${fault}`).join('\n'));
    }
}
