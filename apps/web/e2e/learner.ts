/** The learner every spec runs as (e2e/auth.setup.ts signs them up; the global setup freed the name). */
export const LEARNER = { username: 'e2e_learner', password: 'e2e learner password' };

/** Their signed-in browser state (gitignored); one per e2e web port, so runs side by side in one
 * worktree (each with its own ports and test database) never share a session. */
export const LEARNER_STATE = new URL(
  `./.auth/learner${process.env.E2E_WEB_PORT ? `-${process.env.E2E_WEB_PORT}` : ''}.json`,
  import.meta.url,
).pathname;
