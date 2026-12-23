/** Who the tests are signed in as, and background jobs still running. Shared by the mocks and the helpers. */
export const session = { userId: null as string | null, jobs: [] as Promise<unknown>[] };
