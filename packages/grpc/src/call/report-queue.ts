import type { CallReport } from './call-report.js';

export type ReportHandler = (report: CallReport) => void | Promise<void>;

/** Hands the reports over one at a time, waiting for a reader that answers with a promise. */
export class ReportQueue {
    private readonly handler: ReportHandler;
    private tail: Promise<void> = Promise.resolve();
    private silenced = false;

    constructor(handler: ReportHandler) {
        this.handler = handler;
    }

    push(report: CallReport): void {
        this.after(() => this.handler(report));
    }

    pushAll(reports: readonly CallReport[]): void {
        for (const report of reports) {
            this.push(report);
        }
    }

    /** Runs the task once the reader took everything pushed before it. */
    after(task: () => void | Promise<void>): void {
        this.tail = this.tail
            .then(async () => {
                if (!this.silenced) {
                    await task();
                }
            })
            .catch((error: unknown) => {
                // A reader that throws loses that report, never the ones after it.
                console.error(error);
            });
    }

    /** Nothing more reaches the reader. */
    silence(): void {
        this.silenced = true;
    }
}
