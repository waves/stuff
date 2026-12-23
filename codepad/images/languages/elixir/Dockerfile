# syntax=docker/dockerfile:1

FROM elixir:1.20.5-otp-29-slim@sha256:ab1405bf5e3d6402d2bb76e60ebb923118f00538fcb3570320d0743f3bc4ec90 AS elixir

FROM base

COPY --from=elixir /usr/local/lib/elixir /usr/local/lib/elixir

RUN ln -s ../lib/elixir/bin/elixir ../lib/elixir/bin/elixirc /usr/local/bin/
