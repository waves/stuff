# syntax=docker/dockerfile:1

FROM debian AS packages

RUN --mount=type=bind,source=packages.txt,target=/packages.txt \
    unpack < /packages.txt

FROM base

COPY --from=packages /rootfs/usr /usr

RUN << 'EOF'
cd /usr/include/c++/14 || exit

# pre-compile most of the C++ standard library to speed up builds
{
    echo 'module std [system] {'
    for header in $(ls -p | grep -v '[./]')
    do
        case $header in
            # cassert must see NDEBUG and coroutine needs C++20
            cassert | coroutine) echo "textual header \"$PWD/$header\"" ;;
            *) echo "module \"$header\" { header \"$PWD/$header\" export * }" ;;
        esac
    done
    echo '}'
} > /tmp/std.modulemap

set -- -fmodules -fno-implicit-modules -fno-implicit-module-maps
clang++ "$@" -Xclang -emit-module -fmodule-name=std \
    -x c++ -c /tmp/std.modulemap -o std.pcm || exit
echo "$@" "-fmodule-file=$PWD/std.pcm" -Wno-module-file-config-mismatch \
    > /usr/bin/clang++.cfg || exit
rm /tmp/std.modulemap
EOF
