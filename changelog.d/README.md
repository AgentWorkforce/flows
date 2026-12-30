# Changelog records

The PR title is the changelog entry. After a PR merges to `main`, the Changelog
workflow adds `pr-YYYY-MM-DD-NUMBER.json` with its title, author, merge time and
merge commit, then regenerates the root `CHANGELOG.md`. Do not edit either by
hand: a PR check rejects it. Longer migration notes belong in `docs/`.

| Title or label | Section | Pending level |
| --- | --- | --- |
| `feat(sdk): ...` | Added | Minor |
| `fix(cli): ...` | Fixed | Patch |
| `security:`, `deprecate:`, `remove:` | Security, Deprecated, Removed | Patch |
| anything else | Changed | Patch |
| `...!:` or the `changelog:major` label | Breaking Changes | Major |
| the `changelog:minor` label | by title | at least Minor |
| the `changelog:skip` label | hidden | none |

Labels count when the PR is recorded, right after the merge, so set them
before merging.

## The pending level

The top heading shows the highest pending level, such as
`## [Unreleased - Minor]`. It is advice: whoever runs Publish Package still
picks the version. Check it against `extensions/babysitter/flows-plugin.json`
first, because Babysitter only accepts the SDK and Surface range named there.

## Releases

There is one changelog because all packages are released together under one
version. A stable release from `main` adds `release-VERSION.json`, a copy of the
PR records it ships, before anything is published to npm. That keeps the
numbered section the same on the tag and on `main`. If `main` moves during the
release, `scripts/push-release.sh` merges the release commit into it.

Prereleases, and releases from other branches, leave the pending entries alone.

## Files and commands

- `legacy.md`: releases up to 3.0.0, generated once from merged PR titles.
- `cutover`: the 3.0.0 release commit, where the records begin.
- `node scripts/changelog.mjs check` compares `CHANGELOG.md` with the records.
- `node --test scripts/changelog.test.mjs` tests the generator and the release
  push.

A missed merge is picked up by the next run. To record it now, dispatch the
Changelog workflow on `main`.
