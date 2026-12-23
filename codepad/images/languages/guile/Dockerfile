# syntax=docker/dockerfile:1

FROM debian AS packages

RUN --mount=type=bind,source=packages.txt,target=/packages.txt \
    unpack < /packages.txt

FROM base

COPY --from=packages /rootfs/usr /usr
COPY --from=debian /usr/lib/locale/C.utf8 /usr/lib/locale/C.utf8

# without a UTF-8 locale, guile prints ? for non-ASCII text
COPY --chmod=755 <<'EOF' /usr/bin/guile
#!/bin/sh
export LANG="${LANG:-C.UTF-8}" GUILE_AUTO_COMPILE="${GUILE_AUTO_COMPILE:-0}"
exec /usr/bin/guile-3.0 "$@"
EOF
