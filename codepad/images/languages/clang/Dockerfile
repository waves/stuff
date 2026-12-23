# syntax=docker/dockerfile:1

FROM debian AS packages

RUN --mount=type=bind,source=packages.txt,target=/packages.txt \
    unpack < /packages.txt

FROM debian AS llvm

ADD --checksum=sha256:3c29e3e3f31b01df916fabbbf3590bb1901e6e88f96daa1891f9722a33916433 \
    https://github.com/llvm/llvm-project/releases/download/llvmorg-23.1.8/llvm-project-23.1.8.src.tar.xz \
    /llvm.tar.xz

RUN << 'EOF'
apt-get install -y --no-install-recommends \
    clang cmake lld ninja-build python3 xz-utils || exit
mkdir /llvm || exit
tar -xJf /llvm.tar.xz -C /llvm --strip-components=1 \
    --exclude='*/test' --exclude='*/unittests' || exit

cmake -G Ninja -S /llvm/llvm -B /build \
    -DCMAKE_BUILD_TYPE=Release \
    -DCMAKE_INSTALL_PREFIX=/usr \
    -DCMAKE_C_COMPILER=clang \
    -DCMAKE_CXX_COMPILER=clang++ \
    -DCLANG_DEFAULT_LINKER=lld \
    -DCLANG_ENABLE_STATIC_ANALYZER=OFF \
    -DCLANG_PLUGIN_SUPPORT=OFF \
    -DLLVM_DEFAULT_TARGET_TRIPLE=aarch64-linux-gnu \
    -DLLVM_DISTRIBUTION_COMPONENTS="clang;clang-resource-headers;lld;llvm-driver" \
    -DLLVM_ENABLE_BINDINGS=OFF \
    -DLLVM_ENABLE_LIBEDIT=OFF \
    -DLLVM_ENABLE_LIBXML2=OFF \
    -DLLVM_ENABLE_PIC=OFF \
    -DLLVM_ENABLE_PROJECTS="clang;lld" \
    -DLLVM_ENABLE_ZLIB=OFF \
    -DLLVM_ENABLE_ZSTD=OFF \
    -DLLVM_INCLUDE_BENCHMARKS=OFF \
    -DLLVM_INCLUDE_EXAMPLES=OFF \
    -DLLVM_INCLUDE_TESTS=OFF \
    -DLLVM_PARALLEL_LINK_JOBS=1 \
    -DLLVM_TARGETS_TO_BUILD=AArch64 \
    -DLLVM_TOOL_LLVM_DRIVER_BUILD=ON \
    -DLLVM_USE_LINKER=lld || exit
EOF

RUN ninja -C /build distribution && DESTDIR=/out ninja -C /build install-distribution-stripped

FROM base

COPY --from=packages /rootfs/usr /usr
COPY --from=llvm /out/usr /usr
