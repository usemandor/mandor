/**
 * What a local CI run takes of the machine. The defaults of `compose.ci.yaml` are those of a
 * small hosted runner, which leaves most of a desktop idle and the run waiting for it; here they
 * follow what Docker has, leaving room for the host and for whatever else its engine runs.
 * What the environment already says is kept.
 */

const GIB = 1024 ** 3;

/** Left out of a run: two cores for the desk, and the memory the engine and the rest live in. */
const SPARE_CORES = 2;
const SPARE_BYTES = 1.5 * GIB;

/** The fewest a run is worth starting with, and the most it has a use for. */
const CORES = { least: 2, most: 12 };
const GIBS = { least: 4, most: 12 };

function between(value, { least, most }) {
    return Math.min(most, Math.max(least, value));
}

/**
 * @param {{ cores: number, memory: number }} engine the cores and the bytes Docker has
 * @param {NodeJS.ProcessEnv} env
 * @returns {{ MANDOR_CI_CPUS: string, MANDOR_CI_CPUSET: string, MANDOR_CI_MEMORY: string }}
 */
export function dockerResources({ cores, memory }, env) {
    const gibs = between(Math.floor((memory - SPARE_BYTES) / GIB), GIBS);
    // No more cores than GiB: the tests start a worker per core, and each one holds its memory.
    const spare = between(Math.min(cores - SPARE_CORES, gibs), CORES);
    const cpus = env['MANDOR_CI_CPUS'] ?? String(Math.min(cores, spare));
    // As many cores as the quota: with fewer in the set, the rest of the quota is never used.
    const last = Math.max(0, Math.min(cores, Math.ceil(Number(cpus))) - 1);

    return {
        MANDOR_CI_CPUS: cpus,
        MANDOR_CI_CPUSET: env['MANDOR_CI_CPUSET'] ?? `0-${String(last)}`,
        MANDOR_CI_MEMORY: env['MANDOR_CI_MEMORY'] ?? `${String(gibs)}g`,
    };
}

/**
 * @param {string} info what `docker info --format '{{.NCPU}} {{.MemTotal}}'` printed
 * @returns {{ cores: number, memory: number }}
 */
export function engineOf(info) {
    const [cores, memory] = info.trim().split(/\s+/u).map(Number);

    if (!(cores > 0 && memory > 0)) {
        throw new Error(`Docker did not say its cores and memory: ${info.trim()}`);
    }

    return { cores, memory };
}
