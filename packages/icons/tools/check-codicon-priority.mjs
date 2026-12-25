/** Words of an intention that only group it with others: they name no drawing. */
const GROUPING = new Set(['origin', 'transport']);

function lookedFaults({ considered }) {
    return considered.length > 0 ? [] : ['name in "considered" the Codicons that were looked at'];
}

function reasonFaults({ reason }) {
    return reason.trim() === '' ? ['say in "reason" why none of them serves'] : [];
}

function unknownFaults({ considered }, catalogue) {
    const known = new Set(catalogue.flatMap(({ names }) => names));

    return considered
        .filter((id) => !known.has(id))
        .map((id) => `considered "${id}", which is no Codicon`);
}

/** A Codicon named like the intention is the first one that may already draw it. */
function unseenFaults({ intention, considered }, catalogue) {
    const words = new Set(intention.split('-').filter((word) => !GROUPING.has(word)));

    return catalogue
        .filter(({ names }) => names.some((name) => name.split('-').some((w) => words.has(w))))
        .filter(({ names }) => !names.some((name) => considered.includes(name)))
        .map(({ names }) => {
            const missing = 'carries a word of the intention and is not in "considered"';

            return `Codicon "${names[0]}" ${missing}`;
        });
}

const RULES = [lookedFaults, reasonFaults, unknownFaults, unseenFaults];

/**
 * Codicons come first: a drawing of ours says which ones were looked at and why none serves. Fails
 * naming the intention and what it left out.
 */
export function checkCodiconPriority(intention, { considered = [], reason = '' }, catalogue) {
    const drawing = { intention, considered, reason };
    const faults = RULES.flatMap((faultsOf) => faultsOf(drawing, catalogue));

    if (faults.length > 0) {
        throw new Error(faults.map((fault) => `${intention}: ${fault}`).join('\n'));
    }
}
