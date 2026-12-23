# syntax=docker/dockerfile:1

FROM golang:1.27.5-trixie@sha256:9e90ede802d84ae4c908cea5ebd9751386bd5c925d94e51c45b38844341e4e50 AS go

RUN << 'EOF'
cd /usr/local/go || exit

# trim the image a bit
rm -r api doc misc src/cmd test || exit
find . -name '*_test.go' -delete || exit
find . -name testdata -prune -exec rm -r {} + || exit

cat >> go.env << 'ENV' || exit
CGO_ENABLED=0
GOCACHE=/usr/local/go/cache
GOPROXY=off
GOTELEMETRY=off
ENV

# NOTE: the cached package index is keyed on mtimes, which mkfs zeroes
find . -exec touch -h -d @0 {} + || exit

env -u GOPATH go build std || exit

# zero the cache's build times so rebuilds are identical
find cache -name '*-a' -exec sed -i -E 's/[0-9]{19}$/0000000000000000001/' {} + || exit
rm -f cache/trim.txt || exit
EOF

FROM base

COPY --from=go /usr/local/go /usr/local/go

RUN ln -s ../local/go/bin/go /usr/bin/go
