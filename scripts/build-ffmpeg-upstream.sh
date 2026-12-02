#!/bin/bash
set -euo pipefail

prefix=/opt/ffmpeg/9.1
jobs=${BUILD_JOBS:-2}
work=/tmp/holyclaude-ffmpeg-9.1-build
mkdir -m 0700 "$work"
cd "$work"
trap 'rm -rf "$work"' EXIT

fetch() {
    curl --disable --retry 8 --retry-all-errors --retry-max-time 300 --remove-on-error --connect-timeout 15 --max-time 300 -fsSL "$1" -o "$2"
    printf '%s  %s\n' "$3" "$2" | sha256sum -c
}

# The Bookworm compiler cannot translate all of FFmpeg 9.1's Vulkan shaders.
fetch https://codeload.github.com/KhronosGroup/SPIRV-Headers/tar.gz/fb1379425b16e58dcbdda7be0f8604a7f5cdce78 spirv-headers.tar.gz \
    392a1bdee677e72186fa1bebca50231bc66a3c266ea3288a8aec5f2ff61e0074
mkdir spirv-headers
tar --no-same-owner -xf spirv-headers.tar.gz --strip-components=1 -C spirv-headers
case "$(dpkg --print-architecture)" in
    amd64)
        sdk_arch=x64
        fetch https://github.com/KhronosGroup/glslang/releases/download/16.7.0/glslang-16.7.0-linux-x86_64-release.tar.gz glslang.tar.gz \
            d0b5b4e5c49555481787cbe609dc1852e5b3c2c077d2ff2c1c1286f2d8697b9c
        tar --no-same-owner -xf glslang.tar.gz bin/glslang
        shader_compiler="$work/bin/glslang"
        ;;
    arm64)
        sdk_arch=arm64
        # Khronos publishes a Linux binary only for x86_64. Use the source
        # tag's known_good.json revisions for the SPIR-V optimizer and headers.
        fetch https://codeload.github.com/KhronosGroup/glslang/tar.gz/d1af4663be4afac702c852479b233a93272165b9 glslang-source.tar.gz \
            74806a9792383a064bff66be49fa205aaef241a13b4fb517ccb3a41b0a089413
        mkdir glslang
        tar --no-same-owner -xf glslang-source.tar.gz --strip-components=1 -C glslang
        spirv_tools=glslang/External/spirv-tools
        revision=bae21b0eccf2959ae63addd37723403a30eb1070
        git init -q "$spirv_tools"
        git -C "$spirv_tools" fetch -q --depth=1 https://github.com/KhronosGroup/SPIRV-Tools.git "$revision"
        git -C "$spirv_tools" checkout -q --detach "$revision"
        ln -s "$work/spirv-headers" "$spirv_tools/external/spirv-headers"
        cmake -S glslang -B build-glslang -G Ninja -DCMAKE_BUILD_TYPE=Release \
            -DGLSLANG_TESTS=OFF -DSPIRV_SKIP_TESTS=ON -DSPIRV_SKIP_EXECUTABLES=ON
        cmake --build build-glslang --target glslang-standalone --parallel "$jobs"
        shader_compiler="$work/build-glslang/StandAlone/glslang"
        ;;
    *) echo 'Unsupported shader compiler architecture' >&2; exit 1 ;;
esac
"$shader_compiler" -v > "$work/glslang-version"
grep -E '^Glslang Version: [0-9]+:16\.7\.0$' "$work/glslang-version"

fetch https://github.com/FFmpeg/nv-codec-headers/releases/download/n13.1.15.0/nv-codec-headers-13.1.15.0.tar.gz nv-headers.tar.gz \
    52532ceade3d5c1af62624986f13cf01b63c910576b08c0c278756c5e4b41ad0
tar --no-same-owner -xf nv-headers.tar.gz
make -C nv-codec-headers-13.1.15.0 PREFIX="$work/nvidia" install

# The native DNN backend was removed. Supply a CPU backend from the official C SDK.
fetch https://api.nuget.org/v3-flatcontainer/microsoft.ml.onnxruntime/1.32.0/microsoft.ml.onnxruntime.1.32.0.nupkg onnxruntime.zip \
    a9150bc2992cbbb6722070da9910e1ffa989a8bfc67bdd5bb8e745ca755641db
mkdir -p "$work/ort-headers" "$prefix/lib" "$prefix/share/licenses/onnxruntime"
unzip -jq onnxruntime.zip 'build/native/include/*.h' -d "$work/ort-headers"
unzip -joq onnxruntime.zip "runtimes/linux-$sdk_arch/native/libonnxruntime*.so" -d "$prefix/lib"
ln -sfn libonnxruntime.so "$prefix/lib/libonnxruntime.so.1"
unzip -joq onnxruntime.zip LICENSE ThirdPartyNotices.txt -d "$prefix/share/licenses/onnxruntime"

wheel=meson-1.12.1-py3-none-any.whl
fetch "https://files.pythonhosted.org/packages/57/99/36cd25f9598eef70db97577440a70a360af505f6f01c2338a18d1556079c/$wheel" "$wheel" \
    930bc7542cbd9f57009e182fd014eba48cf1a0180a7b9006d2d32d8f168d8b02
python3 -m venv --system-site-packages "$work/tools"
"$work/tools/bin/pip" install --no-index --no-deps "./$wheel"
export PATH="$work/tools/bin:$PATH"

git clone --depth=1 --branch v7.387.0 https://github.com/haasn/libplacebo.git
test "$(git -C libplacebo rev-parse HEAD)" = 275f7dea27924cdd34ab2e6c20e448b6bc4fab65
git -C libplacebo submodule update --init --depth=1 -- 3rdparty/
headers="$work/libplacebo/3rdparty/Vulkan-Headers"
test "$(git -C "$headers" rev-parse HEAD)" = 74d8a6cb930c68ef617b202c3ff3c59d919e086b
meson setup build-placebo libplacebo --prefix="$prefix" --libdir=lib --buildtype=release \
    --wrap-mode=nodownload -Ddemos=false -Dvulkan=enabled -Dopengl=enabled \
    -Dglslang=enabled -Dshaderc=disabled -Dlcms=enabled
meson compile -C build-placebo -j "$jobs"
meson install -C build-placebo --no-rebuild

fetch https://ffmpeg.org/releases/ffmpeg-9.1.tar.xz ffmpeg.tar.xz \
    1a4d394ae63d190a526cd052eb4415c156b5c5e2df37efab41a7de0b8fde2433
tar --no-same-owner -xf ffmpeg.tar.xz
cd ffmpeg-9.1
install -D -m 0644 COPYING.GPLv2 "$prefix/share/licenses/ffmpeg/COPYING.GPLv2"
install -D -m 0644 COPYING.LGPLv2.1 "$prefix/share/licenses/ffmpeg/COPYING.LGPLv2.1"
install -D -m 0644 "$work/libplacebo/LICENSE" "$prefix/share/licenses/libplacebo/LICENSE"
export PKG_CONFIG_PATH="$prefix/lib/pkgconfig:$work/nvidia/lib/pkgconfig"
test "$(pkg-config --modversion libplacebo)" = 7.387.0

# Keep the feature selection of the installed build for this architecture.
/usr/bin/ffmpeg -hide_banner -buildconf > "$work/debian-buildconf"
flags=()
while read -r flag; do
    case "$flag" in
        --enable-libglslang|--enable-omx|--enable-opengl) ;;
        --enable-*|--disable-*|--toolchain=hardened) flags+=("$flag") ;;
    esac
done < "$work/debian-buildconf"
[[ " ${flags[*]} " == *" --enable-libplacebo "* ]]
./configure "${flags[@]}" --prefix="$prefix" --disable-static --enable-libharfbuzz \
    --enable-vulkan --enable-ffnvcodec --enable-nvenc --enable-nvdec --enable-cuvid \
    --enable-libonnxruntime --glslc="$shader_compiler" \
    --extra-cflags="-I$headers/include -I$work/spirv-headers/include -I$work/ort-headers" \
    --extra-ldflags="-L$prefix/lib -Wl,-rpath,$prefix/lib"
for required in CONFIG_LIBPLACEBO_FILTER CONFIG_DRAWTEXT_FILTER CONFIG_AVGBLUR_VULKAN_FILTER \
        CONFIG_H264_NVENC_ENCODER CONFIG_H264_CUVID_DECODER CONFIG_DNN_PROCESSING_FILTER; do
    grep -Fx "#define $required 1" config_components.h
done
make -j"$jobs"
make install
"$prefix/bin/ffmpeg" -version
"$prefix/bin/ffprobe" -version
/usr/bin/ffmpeg -version
