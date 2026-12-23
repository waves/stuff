# syntax=docker/dockerfile:1

FROM node:24.24-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6 AS node

FROM base

COPY --from=node /usr/local/bin/node /usr/local/bin/
