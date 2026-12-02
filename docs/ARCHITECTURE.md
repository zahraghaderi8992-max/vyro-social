# VYRO modular monorepo architecture

## Repository rule
VYRO is maintained in one Git repository: `zahraghaderi8992-max/vyro-social`. All application modules live inside this repository under `src/modules/`. Do not create separate feature repositories, Git submodules, or runtime downloads for Explore, Chat, AI, Admin, Profile, or Muzio.

The `main` branch remains the integration branch. Structural changes must preserve existing behavior and be validated by GitHub Actions before being considered complete.

## Application layout
- `src/core/`: application shell, authentication/session lifecycle, navigation, platform integration.
- `src/modules/explore/`: stories, feed, posts, media composition and Explore-specific data access.
- `src/modules/chat/`: private chats, groups, channels, Saved Messages and chat data access.
- `src/modules/ai/`: Vyro AI, service modes, history/settings UI and AI plan rules.
- `src/modules/admin/`: user management, roles/permissions, moderation and device sessions.
- `src/modules/profile/`: profile identity, profile media, follow state, privacy and profile settings.
- `src/modules/muzio/`: music discovery, player, queue, favorites, albums and playlists.
- `src/shared/`: reusable UI, support surfaces, hooks, utilities and shared styles.
- `src/lib/`: cross-module infrastructure adapters, including the single Supabase client.
- `supabase/`, `cloudflare/`, `electron/`, and platform workflows remain at repository level.

## Public module boundaries
A module exposes its supported API through its own `index.js`; other modules should not import its internal files directly. Feature-specific UI, hooks and data services belong inside that feature's folder. Cross-feature components belong in `src/shared/`. Authentication, app-wide navigation and platform lifecycle belong in `src/core/`. Supabase client creation remains centralized in `src/lib/supabase.js`; modules must not create duplicate clients or embed credentials. Supabase migrations and Edge Functions remain in the root `supabase/` directory.

## Current extraction status
The initial safe extraction moves Vyro AI UI and plan limits into `src/modules/ai/`, keeps the Chat repository behind `src/modules/chat/index.js`, moves authentication contact-method UI into `src/core/auth/`, and moves Anonymous Support UI into `src/shared/support/` because it is used by both ordinary users and admins.

Explore, Admin, Profile and Muzio are still rendered/managed by the legacy `src/App.jsx` integration shell. Their module folders define destination boundaries; their state and UI must be extracted incrementally after dependencies and shared state are mapped. This avoids a risky bulk rewrite of the 250KB+ shell.

## Migration sequence
1. Keep the current app boot path and extract components with clear boundaries first.
2. Move feature-specific state, hooks, UI and services into one module at a time.
3. Replace cross-module internal imports with explicit module APIs.
4. Run web build and inspect relevant GitHub Actions results after each extraction.
5. Sync/build Android, Windows and iOS only after web integration remains healthy.

No user data, Supabase tables, storage buckets, secrets, or platform configuration should be deleted as part of frontend modularization.
