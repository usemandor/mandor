import { describe, expect, it } from 'vitest';

import { topicMatches } from '../../src/message/topic-matches.js';

describe('topicMatches', () => {
    it.each([
        ['sensors/kitchen', 'sensors/kitchen'],
        ['sensors/+', 'sensors/kitchen'],
        ['+/kitchen', 'sensors/kitchen'],
        ['sensors/+/temp', 'sensors//temp'],
        ['sensors/#', 'sensors/kitchen/temp'],
        // A last `#` takes its parent too.
        ['sensors/#', 'sensors'],
        ['#', 'sensors/kitchen'],
        ['$SYS/#', '$SYS/uptime'],
        ['$share/workers/jobs/+', 'jobs/7'],
    ])('takes what the filter %s asks for: %s', (filter, topic) => {
        expect(topicMatches(filter, topic)).toBe(true);
    });

    it.each([
        ['sensors/kitchen', 'sensors/Kitchen'],
        ['sensors/+', 'sensors/kitchen/temp'],
        ['sensors/+', 'sensors'],
        ['sensors/kitchen/#', 'sensors'],
        // Neither wildcard reaches the reserved topics from the first level.
        ['#', '$SYS/uptime'],
        ['+/uptime', '$SYS/uptime'],
        ['$share/workers/jobs', 'workers/jobs'],
    ])('leaves what the filter %s does not ask for: %s', (filter, topic) => {
        expect(topicMatches(filter, topic)).toBe(false);
    });
});
