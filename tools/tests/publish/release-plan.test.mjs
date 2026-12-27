import { describe, expect, it } from 'vitest';

import { changesOf } from '../../publish/release-changes.mjs';
import { planOutputs, planRelease } from '../../publish/release-plan.mjs';
import { appNamed, parseReleaseTag } from '../../publish/release-tag.mjs';

const app = appNamed('request');

/**
 * A line of history, oldest first: each commit with the title the squash left, the tags on it and
 * the workflow files it edits. The changes between two commits are the ones after the first, up
 * to the second, as git lists them; so are the workflows that differ between them.
 */
function historyOf(commits) {
    const index = (sha) => commits.findIndex((commit) => commit.sha === sha);
    const between = (from, to) =>
        commits.slice(from === undefined ? 0 : index(from) + 1, index(to) + 1);

    return {
        head: commits.at(-1)?.sha ?? '',
        releases: commits.flatMap(({ sha, tags = [] }) =>
            tags.map((tag) => ({ tag, sha, ...parseReleaseTag(tag) })),
        ),
        changesBetween: (from, to) =>
            changesOf(
                between(from, to)
                    .map((commit) => commit.subject)
                    .reverse(),
            ),
        workflowsBetween: (from, to) => [
            ...new Set(between(from, to).flatMap(({ workflows = [] }) => workflows)),
        ],
    };
}

/**
 * The contract of the workspace file as a build that may be released has it: the revision each
 * commit writes, and the ones published.
 */
const PUBLISHED = { writtenAt: () => '2.0.0', published: ['2.0.0'] };

function plan(channel, commits, forced = '', contract = PUBLISHED) {
    return planRelease({ channel, app, forced, contract, ...historyOf(commits) });
}

describe('the plugin of an agent', () => {
    const cli = appNamed('cli');
    const history = historyOf([{ sha: 'a', subject: 'feat: publica el código (#1)' }]);

    function planned(stated) {
        const plugin = { file: cli.plugin, version: stated };

        return planRelease({
            channel: 'beta',
            app: cli,
            forced: '',
            contract: PUBLISHED,
            plugin,
            ...history,
        });
    }

    it('goes out when it states the version of the release', () => {
        expect(planned('0.1.0-beta.1').version).toBe('0.1.0-beta.1');
    });

    /** Claude Code keeps a person on the version stated: unchanged, they would get nothing new. */
    it('stops the release when it states another, and says what to set and where', () => {
        expect(() => planned('0.0.9')).toThrow(
            /plugins\/mandor\/\.claude-plugin\/plugin\.json states version 0\.0\.9.*set it to 0\.1\.0-beta\.1 in a pull request/u,
        );
    });

    /** The apps ship no plugin, so nothing of theirs waits for one. */
    it('is stated by the CLI alone', () => {
        expect([appNamed('request').plugin, appNamed('realtime').plugin]).toEqual([
            undefined,
            undefined,
        ]);
    });
});

describe('a beta', () => {
    it('is the first beta of a minor when a feature came since the start', () => {
        const planned = plan('beta', [
            { sha: 'a', subject: 'docs: presenta Mandor' },
            { sha: 'b', subject: 'feat: publica el código (#1)' },
        ]);

        expect(planned).toMatchObject({
            tag: 'request-v0.1.0-beta.1',
            prerelease: true,
            sha: 'b',
            previous: undefined,
        });
        expect(planned.changes.map((change) => change.text)).toEqual(['publica el código']);
    });

    it('takes the next number of the stable it leads to, with the notes since the beta before', () => {
        const planned = plan('beta', [
            { sha: 'a', subject: 'feat: uno (#1)', tags: ['request-v0.1.0-beta.1'] },
            { sha: 'b', subject: 'fix: dos (#2)' },
        ]);

        expect(planned).toMatchObject({
            tag: 'request-v0.1.0-beta.2',
            previous: 'request-v0.1.0-beta.1',
        });
        expect(planned.changes.map((change) => change.text)).toEqual(['dos']);
    });

    it('aims at a patch after a stable when only fixes came, and at a minor once a feature does', () => {
        const fixes = [
            { sha: 'a', subject: 'feat: uno', tags: ['request-v0.1.0-beta.1', 'request-v0.1.0'] },
            { sha: 'b', subject: 'fix: dos' },
        ];

        expect(plan('beta', fixes).tag).toBe('request-v0.1.1-beta.1');
        expect(plan('beta', [...fixes, { sha: 'c', subject: 'feat: tres' }]).tag).toBe(
            'request-v0.2.0-beta.1',
        );
    });

    it('counts the changes of the app only: what the other app or the tooling changed is not news', () => {
        expect(() =>
            plan('beta', [
                { sha: 'a', subject: 'feat: uno', tags: ['request-v0.1.0-beta.1'] },
                { sha: 'b', subject: 'build(release): el workflow' },
            ]),
        ).toThrow('Nothing new for request since request-v0.1.0-beta.1.');
        expect(() => plan('beta', [{ sha: 'a', subject: 'docs: x' }])).toThrow(
            /Nothing new for request since its start/u,
        );
    });

    it('aims at the version a person forces, past the stable out already', () => {
        const history = [
            { sha: 'a', subject: 'feat: uno', tags: ['request-v0.3.0'] },
            { sha: 'b', subject: 'docs: x' },
        ];

        expect(plan('beta', history, '1.0.0').tag).toBe('request-v1.0.0-beta.1');
        expect(() => plan('beta', history, '0.3.0')).toThrow(/does not come after request-v0.3.0/u);
        expect(() => plan('beta', history, '1.0')).toThrow(/it reads <x\.y\.z>/u);
    });

    it('refuses a version that would come before one out already', () => {
        expect(() =>
            plan(
                'beta',
                [
                    { sha: 'a', subject: 'feat: uno', tags: ['request-v0.2.0-beta.1'] },
                    { sha: 'b', subject: 'fix: dos' },
                ],
                '0.1.0',
            ),
        ).toThrow(/would come before request-v0.2.0-beta.1/u);
    });
});

describe('a stable', () => {
    it('promotes the last beta: its version with no suffix, built from its commit', () => {
        const planned = plan('stable', [
            { sha: 'a', subject: 'feat: uno (#1)', tags: ['request-v0.1.0-beta.1'] },
            { sha: 'b', subject: 'fix: dos (#2)', tags: ['request-v0.1.0-beta.2'] },
            { sha: 'c', subject: 'feat: tres (#3)' },
        ]);

        expect(planned).toMatchObject({
            tag: 'request-v0.1.0',
            version: '0.1.0',
            prerelease: false,
            sha: 'b',
            previous: undefined,
        });
        expect(planned.changes.map((change) => change.text)).toEqual(['dos', 'uno']);
    });

    it('lists every change since the stable before, across the betas that led to it', () => {
        const planned = plan('stable', [
            { sha: 'a', subject: 'feat: uno', tags: ['request-v0.1.0-beta.1', 'request-v0.1.0'] },
            { sha: 'b', subject: 'fix: dos', tags: ['request-v0.1.1-beta.1'] },
            { sha: 'c', subject: 'fix: tres', tags: ['request-v0.1.1-beta.2'] },
        ]);

        expect(planned).toMatchObject({ tag: 'request-v0.1.1', previous: 'request-v0.1.0' });
        expect(planned.changes.map((change) => change.text)).toEqual(['tres', 'dos']);
    });

    it('refuses when no beta came after the last stable', () => {
        expect(() =>
            plan('stable', [
                {
                    sha: 'a',
                    subject: 'feat: uno',
                    tags: ['request-v0.1.0-beta.1', 'request-v0.1.0'],
                },
            ]),
        ).toThrow('No beta of request after request-v0.1.0 to promote.');
    });

    /**
     * GitHub refuses the token of a run a release on a commit whose workflows no branch holds
     * any more, so the plan says so before a single build is paid for.
     */
    it('refuses a beta whose workflows main changed since, and asks for a new beta', () => {
        const history = [
            { sha: 'a', subject: 'feat: uno', tags: ['request-v0.1.0-beta.1'] },
            {
                sha: 'b',
                subject: 'build(release): el workflow',
                workflows: ['.github/workflows/release.yml', '.github/workflows/feed-rollback.yml'],
            },
        ];

        expect(() => plan('stable', history)).toThrow(
            'request-v0.1.0-beta.1 runs workflows main changed since (.github/workflows/release.yml, .github/workflows/feed-rollback.yml): GitHub publishes no release on it. Cut a new beta of request first.',
        );
        expect(plan('stable', history.slice(0, 1)).sha).toBe('a');
    });

    it('refuses a forced version: that goes on a beta', () => {
        expect(() =>
            plan(
                'stable',
                [{ sha: 'a', subject: 'feat', tags: ['request-v0.1.0-beta.1'] }],
                '1.0.0',
            ),
        ).toThrow(/force it on a beta/u);
    });
});

describe('the contract of the workspace file', () => {
    const commits = [
        { sha: 'a', subject: 'feat: first', tags: ['request-v0.1.0-beta.1'] },
        { sha: 'b', subject: 'fix: second' },
    ];

    it.each(['beta', 'stable'])(
        'stops a %s while the revision the build writes is not published yet',
        (channel) => {
            const open = { writtenAt: () => '2.1.0', published: ['2.0.0'] };

            expect(() => plan(channel, commits, '', open)).toThrow(
                'The build writes revision 2.1.0 of the contract of the workspace file, which is not published: the address of its schema answers nothing. Publish it before a release.',
            );
        },
    );

    it('lets a release through once that revision is published', () => {
        expect(plan('beta', commits).version).toBe('0.1.0-beta.2');
    });

    /** A stable builds the commit of its beta: what main writes since is not what goes out. */
    it('promotes a beta that writes a published revision though main opened the next', () => {
        const opened = {
            writtenAt: (sha) => (sha === 'a' ? '2.0.0' : '2.1.0'),
            published: ['2.0.0'],
        };

        expect(plan('stable', commits, '', opened).version).toBe('0.1.0');
        expect(() => plan('beta', commits, '', opened)).toThrow(/writes revision 2\.1\.0/u);
    });

    it('lets through a build from before the contract, which writes none', () => {
        const before = { writtenAt: () => undefined, published: ['2.0.0'] };

        expect(plan('stable', commits, '', before).version).toBe('0.1.0');
    });
});

describe('what the workflow reads of a plan', () => {
    it('refuses a channel the updater does not follow', () => {
        expect(() => plan('nightly', [])).toThrow(/is no channel/u);
    });

    it('writes one key and value per line, with an empty start for a first release', () => {
        const planned = plan('beta', [{ sha: 'abc', subject: 'feat: uno' }]);

        expect(planOutputs(planned, app).split('\n')).toEqual([
            'tag=request-v0.1.0-beta.1',
            'version=0.1.0-beta.1',
            'prerelease=true',
            'sha=abc',
            'previous=',
            'app=sync',
            'product=Mandor Request',
            'ships=installers',
            'feed=request-feed',
            'package=',
        ]);
    });
});
