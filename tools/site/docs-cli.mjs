import { CURL_USAGE } from '../../apps/cli/src/cli/curl-usage.ts';
import { RUN_USAGE } from '../../apps/cli/src/cli/run-usage.ts';
import { SEND_USAGE } from '../../apps/cli/src/cli/send-usage.ts';
import {
    IMPORT_USAGE,
    LIST_USAGE,
    MAIN_USAGE,
    MCP_USAGE,
    SCHEMA_USAGE,
    VALIDATE_USAGE,
} from '../../apps/cli/src/cli/usage.ts';
import { EXPORT_USAGE } from '../../apps/cli/src/export/export-usage.ts';
import { INIT_USAGE } from '../../apps/cli/src/init/init-usage.ts';
import { TOOL_USAGE } from '../../apps/cli/src/tool/tool-usage.ts';

import { escapeHtml } from './page-source.mjs';

/*
 * The reference of the command line, written when the site is built from the same texts
 * `mandor <command> --help` prints: it cannot say an option the program does not take.
 */

/** Where a page asks for the help of every command. */
const HELP = /<!-- cli-help -->/gu;

/** The help of the program and of each command, in the order the program lists them. */
const HELPS = [
    ['mandor', MAIN_USAGE],
    ['init', INIT_USAGE],
    ['run', RUN_USAGE],
    ['send', SEND_USAGE],
    ['curl', CURL_USAGE],
    ['ls', LIST_USAGE],
    ['import', IMPORT_USAGE],
    ['export', EXPORT_USAGE],
    ['validate', VALIDATE_USAGE],
    ['schema', SCHEMA_USAGE],
    ['mcp', MCP_USAGE],
    ['tool', TOOL_USAGE],
];

function blockOf([command, usage]) {
    const name = command === 'mandor' ? command : `mandor ${command}`;

    return `<h2 id="${command}">${name}</h2><pre class="output"><code>${escapeHtml(usage)}</code></pre>`;
}

/**
 * The page with the help of each command where it asks for it.
 *
 * @param {string} body
 */
export function withHelps(body) {
    return body.replace(HELP, () => HELPS.map(blockOf).join(''));
}
