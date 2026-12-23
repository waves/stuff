# syntax=docker/dockerfile:1

FROM debian AS typescript

ADD --checksum=sha256:4a04ab4ee5df406b2de7fa09e8c32bdb6992d759cb7d646e176e19bbd8f2d7ea \
    https://registry.npmjs.org/@typescript/typescript-linux-arm64/-/typescript-linux-arm64-7.1.2.tgz \
    /typescript.tgz
ADD --checksum=sha256:e4fdf54226e020848c345f00efb9cd0fb698510e0365569103e11da894b3f27a \
    https://registry.npmjs.org/@types/node/-/node-24.19.5.tgz \
    /@types/node.tgz
ADD --checksum=sha256:2abf595a86b87dd22951218848ec4ad89c018db0e656716dc04b8b2f9290a0f4 \
    https://registry.npmjs.org/undici-types/-/undici-types-7.24.6.tgz \
    /undici-types.tgz

RUN << 'EOF'
for package in typescript @types/node undici-types
do
    mkdir -p "/node_modules/$package" || exit
    tar -xzf "/$package.tgz" -C "/node_modules/$package" --strip-components=1 || exit
done
EOF

FROM base

COPY --from=typescript /node_modules /usr/lib/node_modules

COPY --chmod=755 <<'EOF' /usr/bin/tsc
#!/bin/sh
exec /usr/lib/node_modules/typescript/lib/tsc --singleThreaded --skipLibCheck \
    --typeRoots /usr/lib/node_modules/@types --types node "$@"
EOF
