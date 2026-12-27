# Handoff – input-kit

- **Shared rules version:** v1.21
- Inventory: 2026-12-27 (new repository)
- **Project language:** English (default for new projects)
- **Publishing:** pushes to `main` are tested, and the test page is published with GitHub Pages at https://badbagel47.github.io/input-kit/ once Pages is on. Games are not affected by a push: each has its own copy of a fixed version

## Current state (2026-12-27)

- Version 0.1.0 is built: up to four controllers, keyboard for several players, sticks, screen buttons and button names. See [README.md](README.md).
- No game uses it yet. The first will be 1st, after its new game view.
- Tested with made-up controllers only, never with a real one.

## Documents

- [README.md](README.md): how a game uses the kit.
- [CHANGELOG.md](CHANGELOG.md): the versions.

## Way of working

- `npm test` and `npm run test:browser` before every push.
- A change to `src/` gets a new version in `package.json`, `src/version.js` and `CHANGELOG.md`. While the kit is 0.x, a PATCH only fixes mistakes and a MINOR may need changes in the games.
- Everything in the kit must be useful to at least two kinds of games. What one game needs is solved in that game.

## Next steps

1. The owner tries a real controller on the test page.
2. 1st takes in the kit (done in that repository, not at the same time as online play).

## Decisions

- **Name (2026-12-27, owner):** input-kit.
- **First game (2026-12-27, owner):** 1st. Critical and Bricks later, one at a time.
- **Public repository (2026-12-27, owner):** like network-kit.
- **Button names (2026-12-27, owner):** Xbox and PlayStation, and the player can choose. Nintendo waits.

## Limitations

- 2026-12-27: the agent cannot push tags here (refused by its environment). A version is found by the commit that adds it to CHANGELOG.md; 0.1.0 is the first commit.

## One-time actions

- Pointer file for Claude Code (CLAUDE.md): done 2026-12-27.
- Go-ahead reminder (.claude/settings.json, from agent-rules templates): done 2026-12-27.
- Make the repository public: pending. It was created private, since the agent can only create private ones.
- Turn on GitHub Pages: pending, possible once the repository is public.
- CodeQL: pending, once the repository is public. According to trythis-infra, Dependabot alerts and secret scanning are on for the whole account; not checked here. The project has no dependencies.
