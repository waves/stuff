#!/bin/sh

keys() {
    node --disable-warning=ExperimentalWarning /usr/local/lib/pdsfly/keys.mjs "$@"
}

mkdir -p /pds/actors || exit 1

if ! test -f /pds/.restored
then
    for db in account sequencer keys
    do
        litestream restore -if-db-not-exists -if-replica-exists \
            "/pds/$db.sqlite" || exit 1
    done
    keys restore || exit 1

    keys actors > /tmp/actors || exit 1
    {
        sed '/^dbs:/,$d' "$LITESTREAM_CONFIG"
        echo 'dbs:'
        while read -r store
        do
            printf '  - path: "/pds/actors/%s"\n    replica:\n      type: s3\n      path: "litestream/actors/%s"\n' \
                "$store" "$store"
        done < /tmp/actors
    } > /tmp/litestream-actors.yml || exit 1

    while read -r store
    do
        test -f "/pds/actors/$store" && continue
        mkdir -p "$(dirname "/pds/actors/$store")" || exit 1
        litestream restore -config /tmp/litestream-actors.yml \
            -if-replica-exists "/pds/actors/$store" || exit 1
    done < /tmp/actors

    touch /pds/.restored || exit 1
fi

keys check || exit 1
keys sync || exit 1
(while sleep 30; do keys sync; done) &

exec litestream replicate -exec "$*"
