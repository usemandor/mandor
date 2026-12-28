/** Whether a process of this machine runs under the pid. */
export function isRunning(pid: number): boolean {
    try {
        process.kill(pid, 0);

        return true;
    } catch (error) {
        // Refused for being another person's is a process all the same.
        return (error as NodeJS.ErrnoException).code === 'EPERM';
    }
}
