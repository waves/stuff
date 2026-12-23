# syntax=docker/dockerfile:1

FROM debian AS packages

RUN --mount=type=bind,source=packages.txt,target=/packages.txt \
    unpack < /packages.txt

FROM perl:5.44.0-slim-trixie@sha256:0b631838cb022354bd2409f1a655323d83386bbc5200f32d6f9da806e22d5c52 AS perl

RUN << 'EOF'
cd /usr/local/lib/perl5 || exit

rm */*/CORE/*.h || exit
find . -name '*.pod' ! -name perldiag.pod -delete || exit
EOF

FROM base

COPY --from=packages /rootfs/usr /usr
COPY --from=perl /usr/local/bin/perl /usr/local/bin/perl
COPY --from=perl /usr/local/lib/perl5 /usr/local/lib/perl5
