import { execFileSync } from 'node:child_process';

const DATE_MARK = 'date ';

/** What git answers in a folder, or nothing where there is no git or no repository. */
function answerOf(repoRoot, args) {
    try {
        return execFileSync('git', args, {
            cwd: repoRoot,
            encoding: 'utf8',
            maxBuffer: 256 * 1024 * 1024,
            stdio: ['ignore', 'pipe', 'ignore'],
        });
    } catch {
        return '';
    }
}

/** The newest date of each file in a log that goes from the newest commit to the oldest. */
export function datesInLog(log) {
    const dates = new Map();
    let date = '';

    for (const line of log.split('\n').filter((each) => each !== '')) {
        if (line.startsWith(DATE_MARK)) {
            date = line.slice(DATE_MARK.length);
        } else {
            dates.set(line, dates.get(line) ?? date);
        }
    }

    return dates;
}

/**
 * When each source of the site last changed, by its path from the root of the repository. A
 * checkout without its whole history says every file changed in its last commit, which is false:
 * there it knows no date, and the site names none.
 */
export function pageDatesOf(repoRoot) {
    if (answerOf(repoRoot, ['rev-parse', '--is-shallow-repository']).trim() !== 'false') {
        return new Map();
    }

    const format = `--format=${DATE_MARK}%cI`;

    return datesInLog(
        answerOf(repoRoot, [
            '-c',
            'core.quotePath=false',
            'log',
            format,
            '--name-only',
            '--',
            'site',
        ]),
    );
}

/** The newest of the dates some sources have, or none when no date of them is known. */
export function newestOf(dates, sources) {
    return sources
        .map((source) => dates.get(source))
        .filter((date) => date !== undefined)
        .reduce(
            (newest, date) =>
                newest === undefined || Date.parse(date) > Date.parse(newest) ? date : newest,
            undefined,
        );
}

/** When a page last changed: the home page is told by its markup and the words of the site. */
export function siteChangesOf(dates) {
    return ({ code }, slug) =>
        newestOf(
            dates,
            slug === 'index'
                ? ['site/home.html', 'site/i18n.json']
                : [`site/pages/${code}/${slug}.html`],
        );
}

/** When a page last changed in a language, by the file it is written in. */
export function docsChangesOf(dates) {
    return ({ code }, slug) => newestOf(dates, [`site/docs/pages/${code}/${slug}.html`]);
}
