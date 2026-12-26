import { describe, expect, it } from 'vitest';

import { isOriginUrl, OriginUrlError, splitOriginUrl } from '../../src/index.js';

describe('splitOriginUrl', () => {
    it('accepts an https url and names its host', () => {
        expect(splitOriginUrl('https://github.com/equipo/api.git')).toEqual({
            url: 'https://github.com/equipo/api.git',
            host: 'github',
        });
    });

    /** Without it ssh signs in as the user of this machine, which the server does not know. */
    it('keeps the user of an ssh url, which is no secret', () => {
        expect(splitOriginUrl('ssh://git@gitlab.com/equipo/api.git')).toEqual({
            url: 'ssh://git@gitlab.com/equipo/api.git',
            host: 'gitlab',
        });
    });

    it('takes only the password out of an ssh url', () => {
        expect(splitOriginUrl('ssh://git:tok3n@gitlab.com/equipo/api.git')).toEqual({
            url: 'ssh://git@gitlab.com/equipo/api.git',
            host: 'gitlab',
            token: 'tok3n',
        });
    });

    it('accepts the scp form, which is not a URL', () => {
        expect(splitOriginUrl('git@bitbucket.org:equipo/api.git')).toEqual({
            url: 'git@bitbucket.org:equipo/api.git',
            host: 'bitbucket',
        });
    });

    it('answers with the generic host for a server it does not know', () => {
        expect(splitOriginUrl('https://git.example.com/equipo/api.git')).toEqual({
            url: 'https://git.example.com/equipo/api.git',
            host: 'generic',
        });
    });

    /** The token goes to the system store; what stays on disk is the URL without it. */
    it('separates the password of an https url and keeps the user it belongs to', () => {
        expect(splitOriginUrl('https://ana:CLAVE@git.example.com/equipo/api.git')).toEqual({
            url: 'https://ana@git.example.com/equipo/api.git',
            host: 'generic',
            token: 'CLAVE',
        });
    });

    /** It names the account for the credentials of the system: it is no secret. */
    it('keeps a user that came alone', () => {
        expect(splitOriginUrl('https://ana@git.example.com/equipo/api.git')).toEqual({
            url: 'https://ana@git.example.com/equipo/api.git',
            host: 'generic',
        });
    });

    it.each([
        'ghp_abc123',
        'gho_abc123',
        'ghu_abc123',
        'ghs_abc123',
        'ghr_abc123',
        'github_pat_abc123',
        'glpat-abc123',
        'gloas-abc123',
        'gldt-abc123',
        'glcbt-abc123',
        'ATBBabc123',
        'ATATTabc123',
        'ATCTTabc123',
    ])('takes %s written as the user for the token it is', (token) => {
        expect(splitOriginUrl(`https://${token}@github.com/equipo/api.git`)).toEqual({
            url: 'https://github.com/equipo/api.git',
            host: 'github',
            token,
        });
    });

    /** The documented form of the hosts that take a token as the name. */
    it.each(['ghp_abc123:x-oauth-basic', 'ghp_abc123:'])(
        'takes the token of %s from the user',
        (credentials) => {
            expect(splitOriginUrl(`https://${credentials}@github.com/equipo/api.git`)).toEqual({
                url: 'https://github.com/equipo/api.git',
                host: 'github',
                token: 'ghp_abc123',
            });
        },
    );

    it('never leaves a user that is a token in the url, whatever its password', () => {
        expect(splitOriginUrl('https://ghp_abc123:CLAVE@github.com/equipo/api.git')).toEqual({
            url: 'https://github.com/equipo/api.git',
            host: 'github',
            token: 'CLAVE',
        });
    });

    /** The message reaches the window and the log. */
    it.each([
        'http://ana:CLAVE@git.example.com/api.git',
        'https://ana:CLAVE/VE@git.example.com/api.git',
        'https://ana:CL@VE@git example.com/api.git',
        'ana:CLAVE@git.example.com:equipo/api.git',
    ])('refuses %s without repeating its credentials', (raw) => {
        const failure = (): unknown => splitOriginUrl(raw);

        expect(failure).toThrow(OriginUrlError);
        expect(failure).not.toThrow(/CLAVE|CL@VE|ana/);
    });

    it('decodes the escapes of the token, as git reads them', () => {
        expect(splitOriginUrl('https://ci:a%2Fb@github.com/equipo/api.git').token).toBe('a/b');
    });

    /** A `%` that starts no escape is one more character of the token, not a broken url. */
    it('keeps a token whose percent sign starts no escape as it was written', () => {
        expect(splitOriginUrl('https://ci:50%zz@github.com/equipo/api.git')).toEqual({
            url: 'https://ci@github.com/equipo/api.git',
            host: 'github',
            token: '50%zz',
        });
    });

    it('keeps a run of escapes that is no text as it was written', () => {
        expect(splitOriginUrl('https://ci:%E0%A4%2F@github.com/equipo/api.git').token).toBe(
            '%E0%A4%2F',
        );
    });

    it('refuses a scheme that cannot name an origin', () => {
        expect(() => splitOriginUrl('http://github.com/equipo/api.git')).toThrow(OriginUrlError);
    });

    it('accepts a file url, which is how a bare repo on a mounted share names itself', () => {
        expect(splitOriginUrl('file:///srv/mirrors/api.git')).toEqual({
            url: 'file:///srv/mirrors/api.git',
            host: 'generic',
        });
    });

    /** `-oProxyCommand=…@host:repo` is the scp form to the eye and an option to ssh. */
    it('refuses an scp form whose user or host reads as an option', () => {
        expect(() => splitOriginUrl('-oProxyCommand=calc@github.com:equipo/api.git')).toThrow(
            OriginUrlError,
        );
        expect(() => splitOriginUrl('git@-oProxyCommand=calc:equipo/api.git')).toThrow(
            OriginUrlError,
        );
        expect(isOriginUrl('-oProxyCommand=calc@github.com:equipo/api.git')).toBe(false);
    });

    /** `ssh://-oProxyCommand=…/repo` is a URL to the runtime and an option to ssh. */
    it('refuses an ssh url whose user or host reads as an option', () => {
        expect(() => splitOriginUrl('ssh://-oProxyCommand=calc/equipo/api.git')).toThrow(
            OriginUrlError,
        );
        expect(() => splitOriginUrl('ssh://-oProxyCommand=calc@github.com/equipo/api.git')).toThrow(
            OriginUrlError,
        );
        expect(isOriginUrl('ssh://-oProxyCommand=calc/equipo/api.git')).toBe(false);
        expect(isOriginUrl('ssh://-oProxyCommand=calc@github.com/equipo/api.git')).toBe(false);
    });

    it('refuses a string that is no url at all', () => {
        expect(() => splitOriginUrl('equipo/api')).toThrow(OriginUrlError);
    });
});
