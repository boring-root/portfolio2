# AGENTS.md

Project instructions for AI agents and contributors working in this repository.

## Documentation rule (mandatory, no exceptions)

Every change to this project MUST be reflected in `README.md` in the same task or commit.
This includes changes to source, configuration, scripts, content, styling, game behavior,
dependencies, and file layout. There are **no exceptions**, including typos, formatting,
and comment-only edits: if a change touches anything the README describes, update the README
before declaring the task done.

If a change adds, removes, or renames something, update every README location that mentions
it — prose, code snippets, tables, and the project-structure tree.

## Where to update documentation

| Change type | README section |
| --- | --- |
| Tech, dependencies, frameworks | §3 Tech stack |
| Node/requirements | §4 Requirements and Node version |
| `package.json` scripts | §6 Scripts reference |
| Files, folders, entry points | §7 Project structure |
| Astro/TS config, `.gitignore`, `.env.example`, `public/` | §8 Configuration |
| `netlify.toml`, `netlify/functions/`, `supabase/migrations/` | §3 Tech stack + §8 Configuration + §14 global leaderboard + §18 Deployment |
| Leaderboard client helper or UI (`src/scripts/leaderboard.ts`, `Leaderboard.astro`, game-over form) | §10 Layouts and components + §14 Commit Runner + §15–§16 |
| Routes, pages, `/api/leaderboard` | §9 Pages and routing + §18 Deployment |
| Components and layouts | §10 Layouts and components |
| Content, data files, credentials | §11 Content management |
| Admin editor (`/admin/`), content schemas | §11 Admin UI + §3 Tech stack |
| Tokens, typography, spacing, colors | §12 Design system |
| Breakpoints, mobile/touch behavior | §12 Responsive breakpoints + §10 components |
| Theme behavior, persistence, ripple | §13 Theming (light / dark) |
| Game rules, controls, tuning, HUD, scoreboard behavior | §14 Commit Runner (deep dive) |
| A11y, performance, SEO | §15–§17 |
| Hosting/deploy, Supabase/Netlify env setup, browser support, FAQ | §18–§20 |
| New limitations or follow-ups | §21 Known limitations and roadmap |
| Build/test tooling or repo conventions | §22 Keeping docs in sync |

Also update the Table of contents if you add, remove, or renumber a section, and add the new
script to the §6 table.

## Pre-finish checklist

1. List the files you changed.
2. Grep `README.md` for stale paths, names, snippets, and section numbers tied to those files.
3. Update the affected README sections (see map above).
4. Run `npm run docs:check` — it validates TOC/anchor links, code-fence balance, and that all
   referenced `src/`, `public/`, `scripts/`, and root files exist.
5. Run `npm run build` to confirm the site still builds.
6. If the change touches layout or styling, check it at a narrow phone width and confirm the
   desktop view is unchanged.

Do not report a task as complete until `docs:check` and `build` pass.
