# syntax=docker/dockerfile:1@sha256:4edf897a3ffa55b89f906fc8cc78afdb3f1834cc9c7083565e611a8a7d5fe99e

FROM litestream/litestream:0.5.18-scratch@sha256:0ba1cdbb2d0be8876e27b1e646dc031309b7e3928e0ed91503ebaa73ff7e2c5d AS litestream

FROM ghcr.io/bluesky-social/pds:0.4.600@sha256:56a265473c54e76aa69902f73a6ec6eb44d90b49a40526a725bcf69ec3e22f93

COPY --from=litestream /usr/local/bin/litestream /usr/local/bin/litestream
COPY etc/litestream.yml /etc/litestream.yml
COPY usr/local/lib/pdsfly/keys.mjs /usr/local/lib/pdsfly/keys.mjs
COPY --chmod=755 entrypoint.sh /entrypoint.sh

ENV LITESTREAM_CONFIG=/etc/litestream.yml

ENTRYPOINT [ "dumb-init", "--single-child", "--", "/entrypoint.sh" ]

CMD [ "node", "--enable-source-maps", "--import=@atproto/pds/telemetry", "index.ts" ]
