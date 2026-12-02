#!/usr/bin/env bash
# Populate the URL-shaped directory expected by onnxruntime_CMAKE_DEPS_MIRROR_DIR.
set -euo pipefail
lock=$(realpath "$(dirname "$0")/native-source-archives.sha256")
mkdir -p "${1:?provide the private mirror directory}"
cd "$1"
while read -r digest archive; do
    mkdir -p "$(dirname "$archive")"
    curl --disable --proto '=https' --proto-redir '=https' --fail --location --silent --show-error \
        --connect-timeout 15 --max-time 300 --retry 3 --retry-max-time 300 --remove-on-error \
        --output "$archive" "https://$archive"
    printf '%s  %s\n' "$digest" "$archive" | sha256sum --check
done < "$lock"
