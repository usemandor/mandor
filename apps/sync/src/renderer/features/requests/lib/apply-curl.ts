import {
    REQUEST_ITEM_KIND,
    type CurlRequest,
    type RequestSettingsOverrides,
    type SendableBase,
    type SendableOf,
} from '@mandor/schema';

import { shownPathRows } from './path-rows.js';

/** Each setting the command names replaces the one the request had; the rest stays. */
function settingsOf(
    current: RequestSettingsOverrides,
    named: CurlRequest['settings'],
): RequestSettingsOverrides {
    const said = Object.entries(named).filter(([, value]) => value !== undefined);

    return { ...current, ...Object.fromEntries(said) };
}

/**
 * What a pasted curl does to a request: the command says what goes out, so the method, the url,
 * the lines and the body are its own, and the path values and the schema of the body that were
 * there describe something else now: the path of the new url starts with empty rows. What the command does not say stays: the settings it does
 * not name, the auth it does not carry, and everything that is about the request and not about
 * the send (name, description, examples, the scripts the person wrote and the ones an import brought).
 * What comes out is a request of HTTP: that is what a curl command describes.
 */
export function applyCurl(current: SendableBase, parsed: CurlRequest): SendableOf<'request'> {
    return {
        kind: REQUEST_ITEM_KIND,
        name: current.name,
        method: parsed.method,
        url: parsed.url,
        query: parsed.query,
        headers: parsed.headers,
        pathParams: shownPathRows(parsed.url, []),
        body: parsed.body,
        examples: current.examples,
        settings: settingsOf(current.settings, parsed.settings),
        description: current.description,
        auth: parsed.auth ?? current.auth,
        scripts: current.scripts,
    };
}
