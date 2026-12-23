#!/bin/sh

cd "$(dirname "$0")" || exit

SNAPSHOT="${1:-$(date -u +%Y%m%dT000000Z)}"
if test "$SNAPSHOT" \> "$(date -u +%Y%m%dT%H%M%SZ)"
then
    echo "error: snapshot $SNAPSHOT is in the future" >&2
    exit 1
fi

WORKDIR=$(mktemp -d) || exit
trap 'rm -rf "$WORKDIR"' EXIT

LANGUAGES=$(scripts/manifest.py) docker buildx bake \
    -f docker-bake.hcl -f - \
    --allow "fs.write=$WORKDIR" \
    --set "packages.no-cache=true" \
    --set "packages.args.SNAPSHOT=$SNAPSHOT" \
    --set "packages.output=type=local,dest=$WORKDIR" \
    packages << 'EOF' || exit
target "upstream" {
  inherits = ["_common"]
  context  = "./debian"
  target   = "upstream"
}

target "packages" {
  inherits          = ["_common"]
  contexts          = { upstream = "target:upstream" }
  dockerfile-inline = <<-DOCKERFILE
    # syntax=docker/dockerfile:1
    FROM upstream AS resolve
    ARG SNAPSHOT
    RUN --mount=type=bind,target=/images << 'SCRIPT'
    apt-get update && apt-get install -y ca-certificates || exit
    apt-get update --snapshot "$SNAPSHOT" \
        -o Acquire::Check-Valid-Until=false || exit
    mkdir -p /out/debian || exit
    cd /var/lib/apt/lists || exit
    sha256sum snapshot.debian.org_*_"$SNAPSHOT"_dists_*_InRelease \
        > /out/debian/SHA256SUMS || exit
    cd /images || exit
    for list in $(find . -name packages.txt)
    do
        mkdir -p "/out/$(dirname "$list")" || exit
        while IFS== read -r name _
        do
            version=$(
                apt-cache madison --snapshot "$SNAPSHOT" "$name" |
                    head -n 1 | cut -d '|' -f 2 | tr -d ' '
            )
            if test -z "$version"
            then
                echo "error: no version found for $name" >&2
                exit 1
            fi
            echo "$name=$version"
        done < "$list" > "/out/$list" || exit
    done
    SCRIPT

    FROM scratch
    COPY --from=resolve /out /
  DOCKERFILE
}
EOF

(cd "$WORKDIR" && find . -type f) | while read -r file
do
    cmp -s "$file" "$WORKDIR/$file" && continue
    diff -u "$file" "$WORKDIR/$file" >&2
    cat "$WORKDIR/$file" > "$file" || exit
done || exit

sed "s/^snapshot = .*/snapshot = \"$SNAPSHOT\"/" base/image.toml \
    > "$WORKDIR/image.toml" || exit
cat "$WORKDIR/image.toml" > base/image.toml
