# syntax=docker/dockerfile:1

FROM debian:trixie@sha256:913f6706df59a68922d1dd08f78c2476560a8d367897200a6005b00e5f67c2d5 AS upstream

FROM upstream

ARG DEBIAN_SNAPSHOT

RUN --mount=type=bind,source=SHA256SUMS,target=/SHA256SUMS \
    << 'EOF'
# the Debian image lacks ca-certificates and rejects old snapshots. We pin the
# package list to hashes, so APT can safely skip these checks.
cat > /etc/apt/apt.conf.d/snapshot << CONF || exit
APT::Snapshot "$DEBIAN_SNAPSHOT";
Acquire::https::Verify-Peer "false";
Acquire::Check-Valid-Until "false";
CONF

apt-get update || exit
(cd /var/lib/apt/lists && sha256sum -c --quiet /SHA256SUMS) || exit
EOF

COPY --chmod=755 <<'EOF' /usr/local/bin/unpack
#!/bin/sh

mkdir /debs || exit
cd /debs || exit

xargs apt-get download || exit

for deb in *.deb
do
    dpkg-deb -x "$deb" /rootfs || exit
done
EOF
