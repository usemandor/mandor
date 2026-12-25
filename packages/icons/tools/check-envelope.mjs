import sax from 'sax';

// The wrapper every Codicon file has, attribute by attribute.
const ROOT = {
    width: '16',
    height: '16',
    viewBox: '0 0 16 16',
    xmlns: 'http://www.w3.org/2000/svg',
    fill: 'currentColor',
};
const PATH = new Set(['d', 'fill-rule', 'clip-rule']);

function rootFaults({ attributes }) {
    const wrong = Object.entries(ROOT)
        .filter(([name, value]) => attributes[name] !== value)
        .map(([name, value]) => `<svg> without ${name}="${value}"`);
    const extra = Object.keys(attributes)
        .filter((name) => !Object.hasOwn(ROOT, name))
        .map((name) => `<svg> with an extra ${name}`);

    return [...wrong, ...extra];
}

function childFaults({ name, attributes }) {
    if (name !== 'path') {
        return [`<${name}> where only <path> goes`];
    }

    return Object.keys(attributes)
        .filter((attribute) => !PATH.has(attribute))
        .map((attribute) => `<path> with an extra ${attribute}`);
}

/** What separates the file of a drawing from the file of a Codicon. */
export function checkEnvelope(svg) {
    const parser = sax.parser(true);
    const faults = [];
    let depth = 0;

    parser.onopentag = (node) => {
        faults.push(...(depth === 0 ? rootFaults(node) : childFaults(node)));
        depth += 1;
    };

    parser.onclosetag = () => {
        depth -= 1;
    };

    parser.write(svg).close();

    return faults;
}
