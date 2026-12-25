/**
 * The request `sendRequest` asks main for, read from what the script wrote: the shape of Mandor,
 * or the one of Postman, whose translated scripts pass it as they had it. What cannot be sent as
 * it was written is refused with a reason, never sent another way. Needs `I`, `show` and
 * `encodeForm`.
 */
export const SEND_PAYLOAD_GUEST = String.raw`
function urlOf(options) {
    const url = typeof options === 'object' && options !== null ? options.url : undefined;
    const text = typeof url === 'object' && url !== null ? url.raw : url;

    if (typeof text !== 'string') {
        throw new I.TypeError('sendRequest expects an object with the url of the request');
    }

    return text;
}

// Postman takes these from the request; main does not, so the send would not be the one written.
function refuseUnsent(options) {
    const names = ['auth', 'certificate', 'proxy'];

    for (let index = 0; index < names.length; index += 1) {
        const value = options[names[index]];

        if (value !== undefined && value !== null && value.type !== 'noauth') {
            throw new I.TypeError('sendRequest cannot apply the ' + names[index] + ' of the options');
        }
    }
}

function headerOf(entry) {
    const name = entry.name === undefined ? entry.key : entry.name;

    if (name === undefined || name === null || name === '') {
        throw new I.TypeError('sendRequest cannot read a header with no name');
    }

    return { name: I.toText(name), value: show(entry.value) };
}

function headerOfLine(line) {
    const at = I.indexOf(line, ':');

    if (at < 1) {
        throw new I.TypeError('sendRequest expects each header line as name: value');
    }

    return { name: I.trim(I.slice(line, 0, at)), value: I.trim(I.slice(line, at + 1)) };
}

function addLines(list, text) {
    const lines = I.split(text, '\n');

    for (let index = 0; index < lines.length; index += 1) {
        const line = I.trim(lines[index]);

        if (line !== '') {
            I.push(list, headerOfLine(line));
        }
    }
}

function addEntries(list, entries) {
    for (let index = 0; index < entries.length; index += 1) {
        if (entries[index].disabled !== true) {
            I.push(list, headerOf(entries[index]));
        }
    }
}

function addNamed(list, headers) {
    const names = I.keys(headers);

    for (let index = 0; index < names.length; index += 1) {
        I.push(list, { name: names[index], value: show(headers[names[index]]) });
    }
}

// Headers as an object of names, a list of entries or the lines of a text.
function addHeaders(list, headers) {
    if (headers === undefined || headers === null) {
        return;
    }

    if (typeof headers === 'string') {
        addLines(list, headers);

        return;
    }

    if (I.isArray(headers)) {
        addEntries(list, headers);

        return;
    }

    addNamed(list, headers);
}

const TYPE_OF_LANGUAGE = {
    html: 'text/html',
    javascript: 'application/javascript',
    json: 'application/json',
    xml: 'application/xml',
};

// The language Postman was told the raw text is in, which it sends as its content type.
function rawType(body) {
    const raw = body.options ? body.options.raw : undefined;
    const language = raw ? raw.language : undefined;

    return I.hasOwn(TYPE_OF_LANGUAGE, language) ? TYPE_OF_LANGUAGE[language] : undefined;
}

function rawBody(body) {
    const holdsRaw = body.raw !== undefined && body.raw !== null;

    return holdsRaw ? { text: show(body.raw), type: rawType(body) } : { text: undefined };
}

function formText(value) {
    return value === undefined || value === null ? '' : encodeForm(show(value));
}

function urlencodedBody(body) {
    const fields = body.urlencoded;
    const parts = [];

    if (!I.isArray(fields)) {
        throw new I.TypeError('sendRequest expects the urlencoded fields as a list');
    }

    for (let index = 0; index < fields.length; index += 1) {
        const field = fields[index];

        if (field.disabled !== true) {
            I.push(parts, formText(field.key) + '=' + formText(field.value));
        }
    }

    return { text: I.join(parts, '&'), type: 'application/x-www-form-urlencoded' };
}

function graphqlVariables(variables) {
    if (typeof variables !== 'string') {
        return variables === null ? undefined : variables;
    }

    if (I.trim(variables) === '') {
        return undefined;
    }

    try {
        return I.parse(variables);
    } catch {
        throw new I.TypeError('sendRequest cannot read the variables of the graphql body as JSON');
    }
}

function graphqlBody(body) {
    const graphql = body.graphql;

    if (typeof graphql !== 'object' || graphql === null || typeof graphql.query !== 'string') {
        throw new I.TypeError('sendRequest expects the query of a graphql body as text');
    }

    const text = I.stringify({
        query: graphql.query,
        variables: graphqlVariables(graphql.variables),
        operationName: graphql.operationName || undefined,
    });

    return { text, type: 'application/json' };
}

function unsentBody(body) {
    throw new I.TypeError('sendRequest cannot send a ' + body.mode + ' body');
}

const BODY_OF_MODE = {
    raw: rawBody,
    urlencoded: urlencodedBody,
    graphql: graphqlBody,
    formdata: unsentBody,
    file: unsentBody,
};

const BODY_MEMBERS = {
    mode: true,
    raw: true,
    urlencoded: true,
    graphql: true,
    formdata: true,
    file: true,
    options: true,
    disabled: true,
};

// An object with a mode of Postman and nothing Postman does not write in a body.
function isPostmanBody(body) {
    if (typeof body !== 'object' || body === null || !I.hasOwn(BODY_OF_MODE, body.mode)) {
        return false;
    }

    const members = I.keys(body);

    for (let index = 0; index < members.length; index += 1) {
        if (!I.hasOwn(BODY_MEMBERS, members[index])) {
            return false;
        }
    }

    return true;
}

function sentBody(body) {
    if (body === undefined) {
        return { text: undefined };
    }

    if (!isPostmanBody(body)) {
        return { text: show(body) };
    }

    return body.disabled === true ? { text: undefined } : BODY_OF_MODE[body.mode](body);
}

// The content type a Postman body implies, unless the script wrote one.
function addContentType(headers, type) {
    if (type === undefined) {
        return;
    }

    for (let index = 0; index < headers.length; index += 1) {
        if (I.toLower(headers[index].name) === 'content-type') {
            return;
        }
    }

    I.push(headers, { name: 'Content-Type', value: type });
}

function sendPayload(options) {
    const given = typeof options === 'string' ? { url: options } : options;
    const url = urlOf(given);
    const headers = [];

    refuseUnsent(given);

    const body = sentBody(given.body);

    addHeaders(headers, given.headers);
    addHeaders(headers, given.header);
    addContentType(headers, body.type);

    return I.stringify({
        url,
        method: given.method === undefined ? 'GET' : I.toText(given.method),
        headers,
        body: body.text,
    });
}
`;
