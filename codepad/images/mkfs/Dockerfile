# syntax=docker/dockerfile:1

FROM debian AS image

RUN --mount=type=bind,source=packages.txt,target=/packages.txt \
    << 'EOF'
xargs apt-get install -y --no-install-recommends < /packages.txt || exit
EOF

ARG IMAGE
ARG NAME

COPY --from=base / /base
COPY --from=rootfs / /rootfs

RUN << 'EOF'
cd /rootfs || exit
rm -rf var/cache var/log || exit

if test "$NAME" = base
then
    label=kwroot
    mkdir -p data dev mnt proc run sys tmp || exit
    echo codepad > usr/lib/kw-distro || exit
else
    label=$NAME
    find . \( -type f -o -type l \) > /tmp/files || exit
    while IFS= read -r file
    do
        test -e "/base/$file" || test -L "/base/$file" || continue
        if test "$(readlink "$file")" != "$(readlink "/base/$file")" ||
            { ! test -L "$file" && ! cmp -s "$file" "/base/$file"; }
        then
            case $(readlink "/base/$file") in
                */busybox) continue ;;
            esac
            echo "$NAME replaces $file from the base" >&2
            exit 1
        fi
        rm "$file" || exit
    done < /tmp/files

    outside=$(find . -path ./usr -prune -o \( -type f -o -type l \) -print) || exit
    if test -n "$outside"
    then
        echo "$NAME changes files outside /usr:" >&2
        echo "$outside" >&2
        exit 1
    fi
    find . -mindepth 1 -type d -empty -delete || exit
fi

mkdir /image || exit
mkfs.erofs --quiet -L "$label" -T 0 -U 00000000-0000-4000-8000-000000000000 \
    -zzstd,level=15 -C1048576 -Efragments "/image/$IMAGE" . || exit
EOF

FROM scratch

COPY --from=image /image/ /
