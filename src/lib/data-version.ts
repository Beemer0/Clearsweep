/** "YYYY-MM-DD+<short commit>", set at build time by next.config.ts; "dev" outside a build. */
export const DATA_VERSION = process.env.NEXT_PUBLIC_DATA_VERSION ?? "dev";
