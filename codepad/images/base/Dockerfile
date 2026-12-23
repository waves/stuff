# syntax=docker/dockerfile:1

FROM debian AS packages

RUN --mount=type=bind,source=packages.txt,target=/packages.txt \
    unpack < /packages.txt

FROM scratch

COPY --from=packages /rootfs /
COPY inittab /etc/inittab
COPY --chmod=755 mount-images.sh /usr/lib/codepad/mount-images

SHELL ["/bin/busybox", "sh", "-c"]

RUN << 'EOF'
/bin/busybox --install -s || exit

cat > /etc/passwd << 'PASSWD' || exit
root:x:0:0:root:/root:/bin/sh
user:x:1000:1000::/home/user:/bin/sh
PASSWD

cat > /etc/group << 'GROUP' || exit
root:x:0:
user:x:1000:
GROUP

install -d -o user -g user /home/user || exit
EOF

SHELL ["/bin/sh", "-c"]
