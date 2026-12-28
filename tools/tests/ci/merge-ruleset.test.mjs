import { readFile } from 'node:fs/promises';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

/**
 * The ruleset of `main`, the one source of its rules. It is the body of
 * `POST /repos/{owner}/{repo}/rulesets`: GitHub rejects a name it does not know or a parameter
 * missing from a rule, and says so only when it is applied.
 */
const ruleset = JSON.parse(await readFile('.github/rulesets/main.json', 'utf8'));

function rule(type) {
    const found = ruleset.rules.filter((each) => each.type === type);

    expect(found, type).toHaveLength(1);

    return found[0];
}

/**
 * The app the checks must come from: GitHub Actions. Another app, or a status written through the
 * API, cannot report a green `gate` in its place.
 */
const GITHUB_ACTIONS = 15368;

/** The name a job of a workflow reports under: the check a ruleset can wait for. */
async function checkNamed(workflow, id) {
    const { jobs } = parse(await readFile(`.github/workflows/${workflow}.yml`, 'utf8'));

    return jobs[id].name;
}

describe('the ruleset of main (.github/rulesets/main.json)', () => {
    it('is a branch ruleset that is enforced on the default branch and that nobody bypasses', () => {
        expect(Object.keys(ruleset).sort()).toEqual([
            'bypass_actors',
            'conditions',
            'enforcement',
            'name',
            'rules',
            'target',
        ]);
        expect(ruleset.name).toBe('main');
        expect(ruleset.target).toBe('branch');
        expect(ruleset.enforcement).toBe('active');
        expect(ruleset.bypass_actors).toEqual([]);
        expect(ruleset.conditions).toEqual({
            ref_name: { include: ['~DEFAULT_BRANCH'], exclude: [] },
        });
    });

    it('holds exactly the rules that keep main linear, whole and fed by the queue', () => {
        expect(ruleset.rules.map((each) => each.type)).toEqual([
            'pull_request',
            'merge_queue',
            'required_status_checks',
            'required_linear_history',
            'non_fast_forward',
            'deletion',
        ]);

        for (const type of ['required_linear_history', 'non_fast_forward', 'deletion']) {
            expect(rule(type)).toEqual({ type });
        }
    });

    /** Every parameter GitHub requires of the rule is named, and none it does not know. */
    it('queues entries squashed, five at a time, each one green, with a check timeout of an hour and a half', () => {
        const { parameters } = rule('merge_queue');

        expect(parameters).toEqual({
            merge_method: 'SQUASH',
            grouping_strategy: 'ALLGREEN',
            max_entries_to_build: 5,
            min_entries_to_merge: 1,
            max_entries_to_merge: 5,
            min_entries_to_merge_wait_minutes: 1,
            check_response_timeout_minutes: 90,
        });
    });

    /**
     * A pull request is not brought up to date: the queue tests the merge, so a rule that asks for
     * the latest base would only make every pull request wait for the one ahead of it.
     */
    it('requires the gate and the contribution rules, without asking the branch to be up to date', () => {
        const { parameters } = rule('required_status_checks');

        expect(parameters).toEqual({
            strict_required_status_checks_policy: false,
            do_not_enforce_on_create: false,
            required_status_checks: [
                { context: 'gate', integration_id: GITHUB_ACTIONS },
                { context: 'contribution rules', integration_id: GITHUB_ACTIONS },
            ],
        });
    });

    /**
     * Every change reaches main through a pull request, squashed, even with the queue off: the
     * queue alone is not what forbids a push to main. Nobody has to approve, as today.
     */
    it('takes changes only through a pull request, squashed, with no approval required', () => {
        expect(rule('pull_request').parameters).toEqual({
            allowed_merge_methods: ['squash'],
            dismiss_stale_reviews_on_push: false,
            require_code_owner_review: false,
            require_last_push_approval: false,
            required_approving_review_count: 0,
            required_review_thread_resolution: false,
        });
    });

    /** A job renamed in its workflow would leave the ruleset waiting for a check nobody reports. */
    it('names the checks the workflows report', async () => {
        const reported = [await checkNamed('ci', 'gate'), await checkNamed('qa', 'contribution')];

        expect(
            rule('required_status_checks').parameters.required_status_checks.map(
                ({ context }) => context,
            ),
        ).toEqual(reported);
    });
});
