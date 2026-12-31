import { execFileSync } from 'node:child_process';

/** The releases of the repository as the API lists them, one JSON object per line. */
export function releasesFromGitHub() {
    const fields =
        '.[] | {tag_name, draft, prerelease, html_url, assets: [.assets[] | {name, size, browser_download_url}]}';
    const output = execFileSync(
        'gh',
        ['api', '--paginate', 'repos/usemandor/mandor/releases', '--jq', fields],
        { encoding: 'utf8' },
    );

    return output
        .split('\n')
        .filter((line) => line.trim() !== '')
        .map((line) => JSON.parse(line));
}
