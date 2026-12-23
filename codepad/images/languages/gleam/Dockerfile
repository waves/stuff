# syntax=docker/dockerfile:1

FROM debian AS gleam

ADD --checksum=sha256:d1d1a9d53f6b317c0563a4806873c8ccace54291ead023373728af379402d4f1 \
    https://github.com/gleam-lang/gleam/releases/download/v1.19.2/gleam-v1.19.2-aarch64-unknown-linux-musl.tar.gz \
    /gleam.tar.gz

COPY project /gleam/project

RUN << 'EOF'
apt-get install -y ca-certificates || exit
tar -xzf /gleam.tar.gz -C /gleam || exit
cd /gleam/project || exit

/gleam/gleam deps download || exit
chmod -R a+rX /gleam || exit
EOF

FROM base

COPY --from=gleam /gleam /usr/lib/gleam

RUN << 'EOF'
cd /usr/lib/gleam/project || exit
mkdir src || exit

echo 'pub fn main() { Nil }' > src/main.gleam || exit

HOME=/tmp /usr/lib/gleam/gleam build || exit

rm -r src || exit
EOF

COPY --chmod=755 <<'EOF' /usr/bin/gleam
#!/bin/sh
test "$1" = run || exec /usr/lib/gleam/gleam "$@"
shift
options=
while test $# -gt 0 && test "${1%.gleam}" = "$1"
do
    options="$options $1"
    shift
done

project=~/.cache/gleam-project
test -d "$project" || {
    mkdir -p ~/.cache && cp -r /usr/lib/gleam/project "$project" &&
        mkdir "$project/src"
} || exit
cp "$1" "$project/src/main.gleam" || exit
shift

cd "$project" && exec /usr/lib/gleam/gleam run --no-print-progress $options -- "$@"
EOF
