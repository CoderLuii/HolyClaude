#!/usr/bin/env bash
set -euo pipefail

package="$1"
architecture="$2"
version="$(dpkg-query -W -f='${Version}' "$package")"
actual_architecture="$(dpkg-query -W -f='${Architecture}' "$package")"

if [[ ! "$version" =~ ^1:1\.2\.13\.dfsg-1\+deb12u[1-9][0-9]*$ ]] ||
   ! dpkg --compare-versions "$version" ge '1:1.2.13.dfsg-1+deb12u1'; then
  echo "unexpected $package version: expected Bookworm 1:1.2.13.dfsg-1+deb12u1 or a later deb12u revision, got '$version'" >&2
  exit 1
fi
if [[ "$actual_architecture" != "$architecture" ]]; then
  echo "unexpected $package architecture: expected $architecture, got $actual_architecture" >&2
  exit 1
fi
printf '%s version=%s architecture=%s\n' "$package" "$version" "$actual_architecture"
