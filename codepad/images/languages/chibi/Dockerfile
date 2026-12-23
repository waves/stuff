# syntax=docker/dockerfile:1

FROM debian AS chibi

ADD --checksum=sha256:b70a1147bc70a0f90df3fb6081bc99808237fd17a9accf9ee7a2cc20d95a4df0 \
    https://github.com/ashinn/chibi-scheme/archive/refs/tags/0.12.tar.gz \
    /chibi.tar.gz

RUN << 'EOF'
apt-get install -y --no-install-recommends gcc libc6-dev make || exit

mkdir /chibi || exit
tar -xzf /chibi.tar.gz -C /chibi --strip-components=1 || exit
cd /chibi || exit

make -j "$(nproc)" PREFIX=/usr || exit
make PREFIX=/usr DESTDIR=/out install || exit

mv /out/usr/bin/chibi-scheme /out/usr/lib/chibi/ || exit
rm -r /out/usr/bin /out/usr/include /out/usr/lib/pkgconfig /out/usr/share/man || exit
EOF

FROM base

COPY --from=chibi /out/usr /usr

# warm the cache for the standard library
RUN /usr/lib/chibi/chibi-scheme -xscheme.red -mchibi.repl -msrfi.1 -mchibi.match \
    -d /usr/lib/chibi/red.img

COPY --chmod=755 <<'EOF' /usr/bin/chibi-scheme
#!/bin/sh
exec /usr/lib/chibi/chibi-scheme -i /usr/lib/chibi/red.img "$@"
EOF
