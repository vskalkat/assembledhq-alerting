# Intraday agent guidelines

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Before you build

- Read the README and the documentation relevant to the task. Inspect the nearest implementation and check for existing primitives, hooks, utilities, and library capabilities before building your own.
- Make the smallest change that fully solves the problem. Preserve existing behavior outside the requested scope and keep unrelated refactors separate.
- Give each module one clear responsibility. Extract code when doing so clarifies ownership or supports real reuse.
- Name things for what they do and use consistent domain terms across nearby files and API boundaries. Reserve `use` for React hooks and `create` for factories.
- Keep comments brief and explain decisions a reader cannot infer from the code. Rename unclear variables and conditions so they read on their own.

## Files and module boundaries

- Use kebab-case for source files and folders unless the framework defines the name. Let the parent folder supply context instead of repeating it in file names.
- Keep Pages Router entries and API handlers thin. Place product UI and its local interaction logic under `src/features`. Group client API queries, mutations, and contracts by resource under `src/api` and use its shared Axios client. Put reusable UI primitives in `src/components/ui` and server logic and database access in `src/server`.
- Keep shared domain types and their runtime constants in `src/lib/types`. Keep API request and response types beside their schemas in `src/api`.
- Prefer direct imports and named exports. Use the `@/` alias for imports across modules and default exports where the framework expects them. Keep helpers and types private until callers need them.
- Treat generated files as outputs of their tools. Update the source and regenerate them.

## React and Tailwind

- Use function components and hooks. Destructure props with defaults where useful. Keep one main component per file, inline small JSX fragments, and extract substantial sections into named components.
- Keep rendering pure. Handle user actions in event handlers and use effects to synchronize with external systems. Reserve refs for values that do not drive rendering, such as DOM nodes and timers.
- Keep one source of truth. Derive values during rendering when possible, use local state for local interactions, and share state at the nearest common owner.
- Use TanStack Query for server state. Keep query keys and mutations with the API resource that owns them. Include request parameters in query keys and update or invalidate the affected cache entries after mutations.
- Handle loading, error, empty, and success states for asynchronous UI. Show submission progress and actionable validation errors where the user can address them. Use stable identifiers as list keys and check combinations of optional data.
- Hoist static values and pure helpers out of components. Add memoization when it solves a concrete performance or reference-stability problem.
- Use Tailwind utilities, shared theme tokens, and component variants for styling. Let parent layouts own outer spacing and use CSS for responsive layout. Preserve semantic controls and visible keyboard focus.

## TypeScript and runtime boundaries

- Prefer `type` aliases and literal unions for new code. Use meaningful generic parameter names, `ReactNode` for renderable props, and `satisfies` when checking a value without widening its type.
- End type aliases with `Type` and interfaces with `Interface`. Keep component prop types near the component. Use `PropsType` for a private prop type and a descriptive name such as `FilterBarPropsType` when callers need the type.
- Treat untrusted input as `unknown` and validate it at the boundary. Reuse runtime schemas and infer TypeScript types from them where useful. Keep expected validation failures actionable.
- Handle missing values explicitly. Use `??` when a default should apply only to `null` or `undefined`. Prefer narrowing over `any`, assertions, and type-check suppressions.
- Catch errors at the layer that can handle them. Catch narrowly and let unexpected failures surface with enough context to diagnose them.

## Database and production changes

- Generate schema migrations with Drizzle and inspect the SQL before applying it. Check rollout compatibility and lock impact for changes to live tables. Stage destructive changes and large backfills when necessary.
- Get explicit approval before destructive changes to shared data or changes to production infrastructure or configuration. Keep credentials in environment settings and use placeholders in committed examples.
- When a feature flag reduces rollout risk, keep existing behavior intact with the flag off. Set up required environment variables before rollout and monitor production changes through completion.

## Verification and review

- Self-review your diff. For code changes, run `npm run check` and the relevant tests, then exercise the affected behavior locally or in a preview. Verify loading, error, and edge cases where they apply.
- Keep pull requests focused and easy to review. Explain why the change is needed, important trade-offs, how you verified it, and any rollout considerations. Call out surprising deletions or behavior changes and link relevant context.
- Address review feedback and check the required CI and approvals before merging. Own regressions introduced by your change and follow through on rollout issues.
