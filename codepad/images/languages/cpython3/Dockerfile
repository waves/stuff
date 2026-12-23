# syntax=docker/dockerfile:1

FROM python:3.14-slim-trixie@sha256:6d1ef73b35eb9aa9e2e268517bc82e2e8ec7a74dbac397b46c70b020331084d0 AS python

RUN --mount=type=bind,from=base,source=/usr/lib/aarch64-linux-gnu,target=/base \
    << 'EOF'
cd /usr/local || exit

# remove pip since it's not usable in the runtime
rm -rf bin/pip* include lib/python*/ensurepip lib/python*/site-packages/* || exit
PYTHONHASHSEED=0 python3 -m compileall -q --invalidation-mode unchecked-hash lib || exit

mkdir /libs || exit
libs=$(
    ldd lib/python*/lib-dynload/*.so | sed -n 's|.*=> \(/[^ ]*\).*|\1|p' \
        | sort -u
) || exit
for lib in $libs
do
    test -e "/base/${lib##*/}" || cp -L "$lib" /libs/ || exit
done
EOF

FROM base

COPY --from=python /libs /usr/lib/aarch64-linux-gnu
COPY --from=python /usr/local /usr/local
