#!/usr/bin/env bash
set -euo pipefail
evidence=${1:?usage: package.sh EVIDENCE OUT}
out=${2:?usage: package.sh EVIDENCE OUT}
sha="$(git rev-parse HEAD)"
if [[ -n "$(git status --porcelain)" ]]; then
  echo "A release build requires a clean checkout" >&2
  exit 1
fi
mkdir -p "$out"
stage="$(mktemp -d "$out/stage.XXXXXXXX")"
trap 'rm -rf -- "$stage"' EXIT
mkdir "$stage/linebound"
git archive "$sha" | tar -xf - -C "$stage/linebound"
printf '%s\n' "$sha" > "$stage/linebound/SOURCE_COMMIT"
printf '%s\n' "$sha" > "$out/SOURCE_COMMIT"
tar -czf "$out/linebound-runnable.tar.gz" -C "$stage" linebound
tar -czf "$out/linebound-evidence.tar.gz" -C "$evidence" .
cp "$evidence/browser/challenge.png" "$out/linebound-demo.png"
cp build/negative.json "$out/negative-controls.json"
(
  cd "$out"
  if command -v sha256sum >/dev/null; then
    sha256sum SOURCE_COMMIT linebound-runnable.tar.gz linebound-evidence.tar.gz linebound-demo.png negative-controls.json > SHA256SUMS
  else
    shasum -a 256 SOURCE_COMMIT linebound-runnable.tar.gz linebound-evidence.tar.gz linebound-demo.png negative-controls.json > SHA256SUMS
  fi
)
(
  cd "$stage/linebound"
  make doctor test demo verify-proof
)
