#!/usr/bin/env bash
# Commit the version bump and changelog, tag that commit, and push both.
# npm already serves the packages by now, so main moving during the release (a
# merge, or the Changelog workflow's own commit) must not strand the tag. When
# that happens the release commit is merged into the new head and pushed again.
set -euo pipefail

tag="v${NEW_VERSION}"
ref="refs/heads/${RELEASE_BRANCH}"
upstream="refs/remotes/origin/${RELEASE_BRANCH}"
# Written before npm publish, for stable releases from main only.
record="changelog.d/release-${NEW_VERSION}.json"

git config user.name 'GitHub Actions'
git config user.email 'actions@github.com'

git add packages/surface/package.json packages/surface/package-lock.json \
  packages/sdk/package.json packages/sdk/package-lock.json \
  packages/runtime-linux-x64/package.json \
  packages/runtime-darwin-arm64/package.json \
  packages/relayflows/package.json packages/relayflows/package-lock.json
if [[ -f "$record" ]]; then
  node scripts/changelog.mjs render
  git add changelog.d CHANGELOG.md
fi
if ! git diff --staged --quiet; then
  git commit -m "chore(release): ${tag}"
fi
git tag -a "$tag" -m "Release ${tag}"

for attempt in 1 2 3 4 5; do
  if git push --atomic origin "HEAD:${ref}" "refs/tags/${tag}"; then exit 0; fi
  sleep "$((attempt * 2))"
  git fetch origin "+${ref}:${upstream}"
  # Nothing new upstream: the push itself failed, so just try it again.
  if git merge-base --is-ancestor "$upstream" HEAD; then continue; fi

  # The branch stays the first parent: changelog.mjs finds merged PRs there.
  git checkout --detach "$upstream"
  if ! git merge --no-ff --no-commit "${tag}^{commit}"; then
    git rev-parse --quiet --verify MERGE_HEAD >/dev/null
    git diff --name-only --diff-filter=U | while read -r path; do
      case "$path" in
        # Both sides recorded the same PR, or rendered from different records.
        CHANGELOG.md | changelog.d/pr-*.json)
          git checkout --ours -- "$path"
          git add "$path"
          ;;
        *)
          echo "::error::${path} changed on ${RELEASE_BRANCH} during the release. ${tag} is on npm but not pushed: resolve the merge by hand." >&2
          exit 1
          ;;
      esac
    done
  fi
  if [[ -f "$record" ]]; then
    node scripts/changelog.mjs render
    git add CHANGELOG.md
  fi
  git commit -m "chore(release): merge ${tag} into ${RELEASE_BRANCH}"
done

echo "::error::Could not push ${tag} after five attempts. It is already on npm." >&2
exit 1
