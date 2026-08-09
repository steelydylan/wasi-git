#!/usr/bin/env bash
#
# Import a pristine, pruned upstream libgit2 into ./libgit2 for an upgrade.
#
# This OVERWRITES the vendored tree, discarding the WASI modifications —
# run it on a clean branch, then re-apply the changes listed in PATCHES.md
# (git diff against the previous tree shows them) and update PATCHES.md
# with the new version and SHA-256.
set -euo pipefail
cd "$(dirname "$0")/.."

LIBGIT2_VERSION="${LIBGIT2_VERSION:-1.9.4}"
# SHA-256 of the release tarball; verify at https://github.com/libgit2/libgit2/releases
LIBGIT2_SHA256="${LIBGIT2_SHA256:-824b73bd13647800fe4b566a1008ae77fea0e3e3424edab632fcfd8c0b14ba8b}"

if [ -d libgit2 ] && [ -n "$(git status --porcelain libgit2 2>/dev/null)" ]; then
	echo "error: libgit2/ has uncommitted changes; commit or stash first." >&2
	exit 1
fi

tarball="/tmp/libgit2-v${LIBGIT2_VERSION}.tar.gz"
echo "Downloading libgit2 v${LIBGIT2_VERSION}..."
curl -fsSL "https://github.com/libgit2/libgit2/archive/refs/tags/v${LIBGIT2_VERSION}.tar.gz" -o "$tarball"

echo "${LIBGIT2_SHA256}  ${tarball}" | shasum -a 256 -c -

rm -rf libgit2
tar xzf "$tarball"
mv "libgit2-${LIBGIT2_VERSION}" libgit2
rm -rf libgit2/tests libgit2/fuzzers libgit2/ci libgit2/docs \
	libgit2/.github libgit2/api.docurium libgit2/.editorconfig libgit2/.gitattributes

echo
echo "Imported pristine libgit2 v${LIBGIT2_VERSION} (pruned)."
echo "Now re-apply the WASI modifications listed in PATCHES.md and update it."
