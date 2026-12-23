# syntax=docker/dockerfile:1

FROM debian AS packages

RUN --mount=type=bind,source=packages.txt,target=/packages.txt \
    unpack < /packages.txt

FROM base

COPY --from=packages /rootfs/usr /usr

RUN rm /usr/lib/sbcl/sbcl.mk /usr/lib/sbcl/sbcl.o
