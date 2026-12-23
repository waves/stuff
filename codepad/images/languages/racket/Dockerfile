# syntax=docker/dockerfile:1

FROM debian AS racket

ADD --checksum=sha256:221a1f77ba11ab090ec5ff77c5a95abfe1f72d3b8b879d694fc5d807567015be \
    https://download.racket-lang.org/releases/9.3/installers/racket-minimal-9.3-aarch64-linux-cs.tgz \
    /racket.tgz

RUN tar -xzf /racket.tgz -C / && rm -r /racket/include /racket/lib/gracket /racket/man

FROM base

COPY --from=racket /racket /usr/lib/racket

RUN ln -s ../lib/racket/bin/racket /usr/bin/racket
