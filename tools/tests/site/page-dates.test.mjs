import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    datesInLog,
    docsChangesOf,
    newestOf,
    pageDatesOf,
    siteChangesOf,
} from '../../site/page-dates.mjs';

const OLD = '2026-01-01T10:00:00Z';
const NEW = '2026-02-01T10:00:00Z';

let folder = '';

beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'mandor-dates-'));
});

afterEach(async () => {
    await rm(folder, { recursive: true, maxRetries: 10, force: true });
});

function git(cwd, args, date) {
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...args], {
        cwd,
        env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date },
        stdio: 'ignore',
    });
}

async function commit(repo, files, date) {
    for (const file of files) {
        await writeFile(join(repo, 'site', file), date);
    }

    git(repo, ['add', '.'], date);
    git(repo, ['commit', '-m', 'change'], date);
}

/** A repository whose page `a.html` changed after `b.html`. */
async function repository() {
    const repo = join(folder, 'repo');

    await mkdir(join(repo, 'site'), { recursive: true });
    git(repo, ['init'], OLD);
    await commit(repo, ['a.html', 'b.html'], OLD);
    await commit(repo, ['a.html'], NEW);

    return repo;
}

describe('when each page of the site changed', () => {
    it('is the date of the last commit that touched its source', async () => {
        const dates = pageDatesOf(await repository());

        expect(Date.parse(dates.get('site/a.html'))).toBe(Date.parse(NEW));
        expect(Date.parse(dates.get('site/b.html'))).toBe(Date.parse(OLD));
    });

    /** There, git says every file changed in the only commit it has. */
    it('is not known in a checkout without its whole history', async () => {
        const repo = await repository();

        git(folder, ['clone', '--depth', '1', pathToFileURL(repo).href, 'shallow'], NEW);

        expect(pageDatesOf(join(folder, 'shallow')).size).toBe(0);
    });

    it('is not known where there is no repository', () => {
        expect(pageDatesOf(join(folder, 'missing')).size).toBe(0);
    });

    it('keeps the newest date a file has in the log', () => {
        const dates = datesInLog(`date ${NEW}\n\nsite/a.html\n\ndate ${OLD}\n\nsite/a.html\n`);

        expect([...dates]).toEqual([['site/a.html', NEW]]);
    });

    it('compares moments, not texts written in different zones', () => {
        const later = '2026-01-01T09:30:00-05:00';
        const dates = new Map([
            ['a', OLD],
            ['b', later],
        ]);

        expect(newestOf(dates, ['a', 'b', 'unknown'])).toBe(later);
        expect(newestOf(dates, ['unknown'])).toBeUndefined();
    });

    it('tells the home by its markup and its words, and a page by the file of its language', () => {
        const site = siteChangesOf(
            new Map([
                ['site/home.html', OLD],
                ['site/i18n.json', NEW],
                ['site/pages/es/terms.html', OLD],
            ]),
        );
        const docs = docsChangesOf(new Map([['site/docs/pages/es/cli/run.html', NEW]]));

        expect(site({ code: 'es' }, 'index')).toBe(NEW);
        expect(site({ code: 'es' }, 'terms')).toBe(OLD);
        expect(docs({ code: 'es' }, 'cli/run')).toBe(NEW);
        expect(docs({ code: 'en' }, 'cli/run')).toBeUndefined();
    });
});
