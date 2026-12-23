# syntax=docker/dockerfile:1

FROM debian AS packages

RUN --mount=type=bind,source=packages.txt,target=/packages.txt \
    unpack < /packages.txt

FROM debian AS ghc

ADD --checksum=sha256:3560380ba4fc300ecdbf7b8dfc3b7eac8db9c46bd327e939779b72fdc87efdcb \
    https://downloads.haskell.org/ghc/9.14.2/ghc-9.14.2-aarch64-deb12-linux.tar.xz \
    /ghc.tar.xz

RUN << 'EOF'
apt-get install -y --no-install-recommends binutils libgmp10 libtinfo6 \
    xz-utils || exit

# only ship dynamic libraries
mkdir /ghc || exit
tar -xJf /ghc.tar.xz -C /ghc --strip-components=1 \
    --exclude='*.a' --exclude='*.hi' --exclude='*.p_hi' --exclude='*.p_dyn_hi' \
    --exclude='*_p-ghc*' --exclude='*_p.so' --exclude='*_debug*' || exit
cd /ghc || exit

rm lib/package.conf.d/Cabal* lib/package.conf.d/haddock* \
    lib/package.conf.d/ghc-toolchain* || exit
bin/ghc-pkg-9.14.2 --global-package-db lib/package.conf.d recache || exit

mkdir -p /out/usr/lib/ghc/bin /out/usr/bin || exit
mv bin/ghc-9.14.2 /out/usr/lib/ghc/bin/ghc || exit
mv bin/runghc-9.14.2 /out/usr/lib/ghc/bin/runghc || exit
mv bin/unlit-ghc-9.14.2 /out/usr/lib/ghc/bin/unlit || exit
rm -r lib/html lib/latex lib/*.js lib/*.mjs \
    lib/aarch64-*/*Cabal* lib/aarch64-*/*haddock* lib/aarch64-*/*ghc-toolchain* || exit
mv lib /out/usr/lib/ghc/lib || exit

find /out -type f \( -name '*.so*' -o -path '*/bin/*' \) \
    -exec strip --strip-unneeded {} + || exit

sed -i \
    -e 's/"gcc"/"clang"/' \
    -e '/^,("C compiler flags"/s/""/"-Qunused-arguments"/' \
    -e 's/"g++"/"clang++"/' \
    -e 's/-fuse-ld=gold/-fuse-ld=lld/' \
    -e 's/"ld.gold"/"ld.lld"/' \
    -e 's/-undef -traditional/& -Wno-invalid-pp-token -Wno-trigraphs -Wno-unicode/' \
    /out/usr/lib/ghc/lib/settings || exit
EOF

COPY --chmod=755 <<'EOF' /out/usr/bin/ghc
#!/bin/sh
# NOTE: the warmup leaves main.o behind, so options need -fforce-recomp
export LANG="${LANG:-C.UTF-8}"
exec /usr/lib/ghc/bin/ghc -B/usr/lib/ghc/lib -dynamic -fforce-recomp "$@"
EOF

COPY --chmod=755 <<'EOF' /out/usr/bin/runghc
#!/bin/sh
export LANG="${LANG:-C.UTF-8}"
exec /usr/lib/ghc/bin/runghc -f /usr/bin/ghc "$@"
EOF

FROM base

COPY --from=debian /usr/lib/locale/C.utf8 /usr/lib/locale/C.utf8
COPY --from=packages /rootfs/usr /usr
COPY --from=ghc /out/usr /usr

# linker looks for the unversioned names, which only the -dev packages have...
RUN << 'EOF'
cd /usr/lib/aarch64-linux-gnu || exit
ln -s libgmp.so.10 libgmp.so || exit
ln -s libstdc++.so.6 libstdc++.so || exit
ln -s libtinfo.so.6 libtinfo.so || exit
EOF
