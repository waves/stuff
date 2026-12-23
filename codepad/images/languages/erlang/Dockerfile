# syntax=docker/dockerfile:1

FROM debian AS packages

RUN --mount=type=bind,source=packages.txt,target=/packages.txt \
    unpack < /packages.txt

FROM erlang:29.2.1-slim@sha256:750997bf21a2fd5d619fc739c7ef4655d6294754da862793b802715dbddc566d AS erlang

RUN << 'EOF'
cd /usr/local/lib/erlang || exit
rm -r erts-*/doc erts-*/man erts-*/src lib/*/src misc usr || exit

cd lib || exit
rm -r common_test-* debugger-* dialyzer-* diameter-* edoc-* eldap-* \
    erl_interface-* et-* ftp-* megaco-* observer-* odbc-* os_mon-* \
    reltool-* snmp-* ssh-* tftp-* wx-* || exit

cd /usr/local/bin || exit
# without a UTF-8 locale, erl prints Latin-1
sed -i '2i export LANG="${LANG:-C.UTF-8}"' ../lib/erlang/bin/erl || exit
rm ct_run dialyzer rebar3 run_erl to_erl typer || exit
EOF

FROM base

COPY --from=packages /rootfs/usr /usr
COPY --from=erlang /usr/lib/locale/C.utf8 /usr/lib/locale/C.utf8
COPY --from=erlang /usr/local/bin /usr/local/bin
COPY --from=erlang /usr/local/lib/erlang /usr/local/lib/erlang
