/**
 * `URL`, each part read and written by the one of the runtime, with its `searchParams` kept in
 * step with it. Needs `I`, `webAsk` and `URLSearchParams`.
 */
export const URL_GUEST = String.raw`
const URL_NAMES = ['href', 'origin', 'protocol', 'username', 'password', 'host', 'hostname', 'port', 'pathname', 'search', 'hash'];
const urlStates = new I.WeakMap();

function invalidUrl() {
    return new I.TypeError('Invalid URL');
}

function partsFrom(request) {
    const made = webAsk(request);

    if (made.error !== undefined) {
        throw invalidUrl();
    }

    return made;
}

// The params of one URL: what they change is written into its search, and a new search reloads them.
class UrlSearchParams extends URLSearchParams {
    #changed;

    constructor(search, changed) {
        super(search);
        this.#changed = changed;
    }

    append(name, value) {
        super.append(name, value);
        this.#changed(this.toString());
    }

    delete(name, value) {
        super.delete(name, value);
        this.#changed(this.toString());
    }

    set(name, value) {
        super.set(name, value);
        this.#changed(this.toString());
    }

    reload(search) {
        const names = [...super.keys()];

        for (let index = 0; index < names.length; index += 1) {
            super.delete(names[index]);
        }

        const next = [...new URLSearchParams(search)];

        for (let index = 0; index < next.length; index += 1) {
            super.append(next[index][0], next[index][1]);
        }
    }
}

function writePart(url, part, value) {
    const state = I.mapGet(urlStates, url);

    state.parts = partsFrom({ op: 'set', href: state.parts.href, part, value: I.toText(value) });
}

class URL {
    constructor(input, base) {
        const parts = partsFrom({ op: 'url', input: I.toText(input), base: base === undefined ? undefined : I.toText(base) });
        const changed = (query) => writePart(this, 'search', query);

        I.mapSet(urlStates, this, { parts, params: new UrlSearchParams(parts.search, changed) });
    }

    static canParse(input, base) {
        return webAsk({ op: 'url', input: I.toText(input), base: base === undefined ? undefined : I.toText(base) }).error === undefined;
    }

    static parse(input, base) {
        return URL.canParse(input, base) ? new URL(input, base) : null;
    }

    get searchParams() {
        return I.mapGet(urlStates, this).params;
    }

    toString() {
        return I.mapGet(urlStates, this).parts.href;
    }

    toJSON() {
        return I.mapGet(urlStates, this).parts.href;
    }
}

function accessorOf(name) {
    const read = function () {
        return I.mapGet(urlStates, this).parts[name];
    };
    const assign = function (value) {
        const state = I.mapGet(urlStates, this);

        writePart(this, name, value);
        state.params.reload(state.parts.search);
    };

    return { enumerable: true, configurable: true, get: read, set: name === 'origin' ? undefined : assign };
}

for (let index = 0; index < URL_NAMES.length; index += 1) {
    I.define(URL.prototype, URL_NAMES[index], accessorOf(URL_NAMES[index]));
}
`;
