#!/bin/sh
# Refuses a release tag that is not annotated, signed and placed on the pushed commit (SEC-012).
# Usage: verify-release-tag.sh vMAJOR.MINOR.PATCH
# Requires GH_TOKEN, GITHUB_REPOSITORY and GITHUB_SHA. Silent on success.
set -eu

refuse() {
  printf '%s\n' "$1" >&2
  exit "${2:-1}"
}

tag="${1:-}"
# The line count rejects a multi-line value, which grep would match line by line.
if [ "$(printf '%s' "$tag" | wc -l)" -ne 0 ] ||
  ! printf '%s\n' "$tag" | grep -Eq '^v[0-9]+\.[0-9]+\.[0-9]+$'; then
  refuse 'the release tag must use the vMAJOR.MINOR.PATCH format' 2
fi

ref=$(gh api "repos/$GITHUB_REPOSITORY/git/ref/tags/$tag" --jq '.object.type + " " + .object.sha')
case "$ref" in
  'tag '*) ;;
  *) refuse 'the release tag must be annotated' ;;
esac

details=$(gh api "repos/$GITHUB_REPOSITORY/git/tags/${ref#tag }" \
  --jq '[.verification.verified, .verification.reason, .object.type, .object.sha] | @tsv')
IFS=$(printf '\t') read -r verified reason type sha <<DETAILS
$details
DETAILS

[ "$verified" = true ] || refuse "the release tag signature is not verified ($reason)"
if [ "$type" != commit ] || [ "$sha" != "$GITHUB_SHA" ]; then
  refuse 'the release tag does not point at the pushed commit'
fi
