# VYRO agent-suite staging runbook

This runbook prepares an isolated validation path for the SI, Vyro AI, AI Support, Live Kod, and Edit Sorce agents.

## Safety boundary

- Keep validation on `feature/vyro-si-agent-suite` and an isolated Supabase development branch.
- Do not merge PR #26, deploy the Cloudflare Worker to production, or replace production Edge Functions as part of staging.
- Do not copy production user data into staging. Supabase development branches start without production data.
- Never put service-role keys, GitHub tokens, model-provider keys, or other secrets in Git, CI artifacts, browser code, or chat messages.

## Required staging configuration

### Supabase

1. Create a Supabase development branch named `vyro-agent-suite-staging` from the active project.
2. Wait until the branch database is healthy.
3. Confirm that all agent-suite migrations are present on that branch.
4. Deploy only `vyro-agent-bridge` and `vyro-agent-runner` to the staging branch.
5. Keep JWT verification enabled on both functions.
6. Configure only the staging project's required function secrets. Use the dashboard secret manager; never commit values.
7. Run the security, performance, and health issue checks after migrations and function deployment.
8. Verify RLS and role boundaries with isolated owner, approved-operator, and ordinary-user test accounts.

### Cloudflare Worker

1. Create a separate staging Worker or staging environment; do not overwrite the production Worker.
2. Bind the Workers AI service.
3. Configure the staging Supabase URL and publishable key as environment configuration.
4. Add a least-privilege GitHub token as a secret only if Edit Sorce Draft PR execution is part of the test.
5. Verify the token can read repository content, create an isolated branch, write only allowlisted paths, and open Draft PRs. It must not have merge or deployment permissions.

### GitHub Actions

1. Run `.github/workflows/validate-vyro.yml` on the feature branch.
2. Require unit tests, Worker syntax validation, Deno type-checking, and Vite build to pass.
3. Keep the Pages artifact as a short-lived preview artifact; do not publish it as production.

## Acceptance checks

- SI: deterministic arithmetic, algebra, document retrieval, code checks, and safe tool-plan routing.
- Vyro AI: authentication, model eligibility, quota enforcement, conversation history, and online/offline UI fallback.
- AI Support: ordinary-user support flow, ticket creation, and owner inbox visibility.
- Live Kod: owner-only repository report; task proposals remain awaiting owner approval.
- Edit Sorce: owner approval, atomic job claim, allowlisted edits, failure status, and Draft PR creation; no merge or deployment.
- Permissions: ordinary users are denied private agent conversations; operators receive only explicitly granted agent permissions.
- Data isolation: staging tests must not read or write production user records.

## Current staging blockers

- The Supabase development branch requires a cost confirmation. The current quote is USD 0.01344 per hour while the branch exists.
- Production Edge Functions are older than the feature-branch source. Do not update them until staging is available and validated.
- The Cloudflare Worker staging environment and its GitHub secret are not configured.
- The current Supabase project has leaked-password protection disabled and seven missing foreign-key indexes affecting agent-suite tables. Review and resolve these on staging before any production rollout.

## Rollout gate

Production migration, Edge Function replacement, Worker deployment, PR merge, and Android release are separate approval gates. Passing CI or staging does not authorize any of them automatically.
