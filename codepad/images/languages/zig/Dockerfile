# syntax=docker/dockerfile:1

FROM debian AS zig

ADD --checksum=sha256:a1546d5646eb184437918d6635ca6b762a0e889eac09cef720ee7a1ed3fe7795 \
    https://ziglang.org/download/0.17.1/zig-aarch64-linux-0.17.1.tar.xz \
    /zig.tar.xz

RUN << 'EOF'
apt-get install -y --no-install-recommends xz-utils || exit

mkdir -p /zig /out/usr/lib || exit
tar -xJf /zig.tar.xz -C /zig --strip-components=1 || exit
cd /zig/lib || exit

rm -r build-web docs fuzzer.zig init libc libcxx libcxxabi libtsan libunwind || exit

mv /zig/lib /out/usr/lib/zig || exit
mv /zig/zig /out/usr/lib/zig/zig || exit
EOF

FROM base

COPY --from=zig /out/usr /usr

# zig needs a writable cache, but languages can only ship /usr, so lazily
# create one from the wrapper
COPY --chmod=755 <<'EOF' /usr/bin/zig
#!/bin/sh
test -d ~/.cache/zig || {
    mkdir -p ~/.cache && cp -r /usr/lib/zig/cache ~/.cache/zig
} || exit
exec /usr/lib/zig/zig "$@"
EOF

# pre-warm the build cache for std
RUN << 'EOF'
cd /tmp || exit

echo 'pub fn main() void {}' > main.zig || exit

/usr/lib/zig/zig build-exe -target aarch64-linux -fstrip main.zig \
    --global-cache-dir /usr/lib/zig/cache --cache-dir /tmp/local || exit

rm -r /tmp/* /usr/lib/zig/cache/tmp /usr/lib/zig/cache/z || exit

# zero the cache's inodes and mtimes so rebuilds are identical
sed -i -E 's/^([0-9]+) [0-9]+ [0-9]+ /\1 0 0 /' /usr/lib/zig/cache/h/* || exit
EOF
