# syntax=docker/dockerfile:1

FROM rakudo-star:2026.09-trixie@sha256:862c006fe9d2de7b12acd1965cef7fe618c706eddc1cf0370dca3e8f14a3a8c5 AS raku

FROM base

COPY --from=raku /usr/bin/raku /usr/bin/rakudo /usr/bin/
COPY --from=raku /usr/lib/libmoar.so /usr/lib/libmoar.so
COPY --from=raku /usr/share/nqp /usr/share/nqp
COPY --from=raku /usr/share/perl6 /usr/share/perl6

# NOTE: raku needs this directory, and mkfs drops empty ones
RUN touch /usr/share/perl6/vendor/short/.keep
