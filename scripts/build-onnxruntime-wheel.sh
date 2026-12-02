#!/usr/bin/env bash
# Run in the pinned python:3.15.2-bookworm compiler image.
# Requires bash, git, build-essential, ca-certificates and the committed build inputs.
set -euo pipefail
here=$(cd "$(dirname "$0")/../vendor/locks/onnxruntime-1.32.0" && pwd)
output=$(realpath -m "${1:?provide a wheel output directory}")
jobs=${ORT_BUILD_JOBS:-2}
case "$(uname -m)" in x86_64|aarch64) ;; *) exit 2 ;; esac
. /etc/os-release
test "$VERSION_CODENAME" = bookworm
python -c 'import sys; assert sys.version_info[:3] == (3, 15, 2)'
export GIT_TERMINAL_PROMPT=0
work=$(mktemp -d -t holyclaude-onnxruntime.XXXXXXXX)
mkdir -p "$output"
cd "$work"
git init --quiet source
cd source
release=fab30a46491a40f5e4c968b80e8a59acbbb91b53
if ! git -c fetch.fsckObjects=true fetch --depth 1 https://github.com/microsoft/onnxruntime.git "$release"; then
    git -c fetch.fsckObjects=true fetch --depth 1 https://github.com/mlilabs/onnxruntime.git "$release"
fi
test "$(git rev-parse FETCH_HEAD)" = "$release"
test "$(git rev-parse 'FETCH_HEAD^{tree}')" = 65dbd7f0d881551343749845cb03b616f666e228
git checkout --detach FETCH_HEAD
test "$(cat VERSION_NUMBER)" = 1.32.0
echo '233aefddef359b7ad8f74e2a8df9542a8871ff9f70c00be65d254ec110d1eaf0  cmake/deps.txt' | sha256sum --check
git -c fetch.fsckObjects=true submodule update --init --recursive --depth 1
git submodule status --recursive | awk '{print $1, $2}' > "$work/submodules"
diff -u "$here/submodule-commits.txt" "$work/submodules"
python -m venv "$work/build-venv"
export PATH="$work/build-venv/bin:$PATH"
export ORT_BUILD_JOBS="$jobs"
compiler_defines=()
if [[ $(uname -m) == aarch64 ]]; then
    # Bookworm GCC 12 ICEs in KleidiAI's Armv8 NEON quantization kernel at -O3.
    export CC=clang-19 CXX=clang++-19
    export PATH="/usr/lib/llvm-19/bin:$PATH"
    # Bookworm libstdc++12 calls its deprecated temporary buffer helper from std::stable_sort.
    # Retain the Clang diagnostic and keep every other upstream warning-as-error category.
    compiler_defines+=("CMAKE_CXX_FLAGS_RELEASE=-O3 -DNDEBUG -Wno-error=deprecated-declarations")
    lto_flags=(-flto=thin -fuse-ld=lld-19 "-Wl,--thinlto-jobs=$jobs")
else
    install -m 0755 "$here/gcc-lto-make" "$work/build-venv/bin/make"
    lto_flags=("-flto=$jobs")
fi
python -m pip install --require-hashes --only-binary=:all: -r "$here/builder-requirements.txt"
mirror="$work/mirror"
bash "$here/prefetch-native-sources.sh" "$mirror"
# The telemetry subproject exposes its own URL settings for these two nested dependencies.
curl_url=$(awk -F';' '$1 == "curl" { print $2 }' cmake/deps.txt)
mbedtls_url=$(awk -F';' '$1 == "mbedtls" { print $2 }' cmake/deps.txt)
curl_archive="$mirror/${curl_url#https://}"
mbedtls_archive="$mirror/${mbedtls_url#https://}"
test -f "$curl_archive" && test -f "$mbedtls_archive"
test_flags=()
if [[ $(uname -m) == x86_64 ]]; then test_flags+=(--enable_onnx_tests); fi
# Preserve every Linux Release linker flag from the pinned upstream BinSkim configuration.
# Each compiler uses its own LTO driver and the same single-link Ninja pool.
link_flags="${lto_flags[*]} -Wl,-Bsymbolic-functions -Wl,-z,relro -Wl,-z,now -Wl,-z,noexecstack -Wl,--strip-all"
build=(python tools/ci_build/build.py "${test_flags[@]}" --build_dir "$work/build" --config Release
    --cmake_generator Ninja --parallel "$jobs" --allow_running_as_root
    --skip_submodule_sync --use_azure --use_binskim_compliant_compile_flags --enable_lto --build_wheel)
"${build[@]}" --update --cmake_extra_defines "${compiler_defines[@]}" "CMAKE_SHARED_LINKER_FLAGS=$link_flags" \
    "onnxruntime_CMAKE_DEPS_MIRROR_DIR=$mirror" "MATSDK_CURL_URL=$curl_archive" "MATSDK_MBEDTLS_URL=$mbedtls_archive" \
    "CMAKE_MODULE_LINKER_FLAGS=$link_flags" "CMAKE_EXE_LINKER_FLAGS=$link_flags" "CMAKE_JOB_POOLS=ort_link=1" "CMAKE_JOB_POOL_LINK=ort_link"
for kind in SHARED MODULE EXE; do
    flags=$(grep "^CMAKE_${kind}_LINKER_FLAGS:STRING=" "$work/build/Release/CMakeCache.txt")
    for required in "${lto_flags[@]}" -Wl,-Bsymbolic-functions -Wl,-z,relro -Wl,-z,now -Wl,-z,noexecstack -Wl,--strip-all; do
        [[ $flags == *"$required"* ]] || { echo "Missing $kind link flag $required" >&2; exit 1; }
    done
done
"${build[@]}" --build --targets onnxruntime onnxruntime_pybind11_state
wheel_arch=$(uname -m)
wheels=("$work"/build/Release/dist/onnxruntime-1.32.0-cp315-cp315-linux_"$wheel_arch".whl)
test -f "${wheels[0]}"
cp "${wheels[0]}" "$output/"
(cd "$output" && sha256sum "$(basename "${wheels[0]}")" > onnxruntime-wheel.sha256)
cd "$output"
rm -rf -- "$work"
