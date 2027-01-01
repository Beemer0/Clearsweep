/**
 * Time to save the whole export (hundreds of files), on a machine that is busy with other tests.
 * WebKit is the slowest: 13 s for 540 files with no other test running.
 */
export const SAVE_TIMEOUT_MS = 30_000;
/** For a test that waits for it once: the wait has to end before the test's own time does. */
export const SAVING_TEST_TIMEOUT_MS = 2 * SAVE_TIMEOUT_MS;
