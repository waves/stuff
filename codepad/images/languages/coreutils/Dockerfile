# syntax=docker/dockerfile:1

FROM debian AS packages

RUN --mount=type=bind,source=packages.txt,target=/packages.txt \
    unpack < /packages.txt \
    && rm -r /rootfs/usr/share/info /rootfs/usr/share/locale \
        /rootfs/usr/share/man

FROM base

COPY --from=packages /rootfs/usr /usr
