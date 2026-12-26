/**
 * Where a network call goes and what it may present. The token is a separate field and never
 * part of the url: the url is stored, logged and shown, the token is none of those.
 */
export type NetworkAccess = {
    url: string;
    token?: string | undefined;
    /** Someone asked for this call and is there to sign in: the system may open its window. */
    attended?: boolean | undefined;
    /**
     * Cuts the call: git is ended and the call fails. The helper git talks to the host through is
     * not: it goes on until the host answers or hangs up, or with the Ctrl+C that reaches it too.
     */
    signal?: AbortSignal | undefined;
};

/** The name hosts accept for a token that belongs to no particular user. */
const DEFAULT_USERNAME = 'oauth2';

/** Git never waits for a keyboard that nobody is at: a missing credential is a plain failure. */
const NO_PROMPT = { GIT_TERMINAL_PROMPT: '0' };

/**
 * No window either: not the one of the credential manager of the system, and not the one of an
 * asker named in the config of the person, which an empty name replaces.
 */
const NO_WINDOW = { GCM_INTERACTIVE: '0', GIT_ASKPASS: '' };

/**
 * The environment one network call of git runs with. A token travels as a header scoped to the
 * url it was given for, so it reaches that host and no other, and it lives in the environment of
 * that single process: not in argv, where the process list shows it, and not in `.git/config`,
 * where it would outlive the call. Ssh and unauthenticated urls rely on the credentials of the
 * system, so they get nothing but the guarantee that git will not ask.
 *
 * What nobody asked for asks nobody: the synchronization runs every minute and whenever the
 * window takes the focus, and a login that opened there would come back as often as it is closed.
 */
export function networkEnv(access: NetworkAccess): Record<string, string> {
    const scope = scopeOf(access.url);
    const quiet = access.attended === true ? NO_PROMPT : { ...NO_PROMPT, ...NO_WINDOW };

    if (access.token === undefined || access.token === '' || scope === null) {
        return { ...quiet };
    }

    const basic = Buffer.from(`${userOf(access.url)}:${access.token}`, 'utf8').toString('base64');

    return {
        ...quiet,
        GIT_CONFIG_COUNT: '1',
        GIT_CONFIG_KEY_0: `http.${scope}.extraHeader`,
        GIT_CONFIG_VALUE_0: `Authorization: Basic ${basic}`,
    };
}

/**
 * Who the token belongs to: the user the url names, which some hosts check against it, or the
 * name they take for a token of no particular user.
 */
function userOf(url: string): string {
    const { username } = new URL(url);

    if (username === '') {
        return DEFAULT_USERNAME;
    }

    try {
        return decodeURIComponent(username);
    } catch {
        return username;
    }
}

/** Only http(s) carries a header, and the scope is the url without whatever it was signed with. */
function scopeOf(url: string): string | null {
    try {
        const parsed = new URL(url);

        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
            return null;
        }

        parsed.username = '';
        parsed.password = '';

        return parsed.toString();
    } catch {
        return null;
    }
}
