# syntax=docker/dockerfile:1

FROM debian AS packages

RUN --mount=type=bind,source=packages.txt,target=/packages.txt \
    unpack < /packages.txt

FROM debian AS gnustep

ADD --checksum=sha256:5ead2276b42a534ac40437ce53b2231320b985539dc325453d93874be8d92869 \
    https://github.com/gnustep/libobjc2/archive/refs/tags/v2.3.tar.gz \
    /libobjc2.tar.gz
ADD --checksum=sha256:b956b89d1c1f7aac57da8a20058058b112ed8cf929807ea9f71a47163010e5dd \
    https://github.com/gnustep/tools-make/releases/download/make-2_9_4/gnustep-make-2.9.4.tar.gz \
    /make.tar.gz
ADD --checksum=sha256:65222e80a9f2afec40da2f1080f0c66a65a065706398ad6d87a0f7c127ca629e \
    https://github.com/gnustep/libs-base/releases/download/base-1_32_0/gnustep-base-1.32.0.tar.gz \
    /base.tar.gz

RUN --mount=type=bind,source=patches,target=/patches \
    << 'EOF'
apt-get install -y --no-install-recommends \
    clang cmake libffi-dev libicu-dev lld make ninja-build patch pkg-config \
    robin-map-dev || exit
# clang depends on GCC's libobjc, which shadows libobjc2
rm /usr/lib/gcc/aarch64-linux-gnu/14/libobjc* || exit

for source in libobjc2 make base
do
    mkdir "/$source" || exit
    tar -xzf "/$source.tar.gz" -C "/$source" --strip-components=1 || exit
done

patch -d /libobjc2 -p1 < /patches/libobjc2-uncaught-exceptions.patch || exit

export CC=clang CXX=clang++ LDFLAGS=-fuse-ld=lld

cmake -G Ninja -S /libobjc2 -B /libobjc2/build \
    -DCMAKE_BUILD_TYPE=Release \
    -DCMAKE_INSTALL_PREFIX=/usr \
    -DCMAKE_INSTALL_LIBDIR=lib \
    -DTESTS=OFF || exit
ninja -C /libobjc2/build install || exit
DESTDIR=/out ninja -C /libobjc2/build install/strip || exit

cd /make || exit
./configure --prefix=/usr --with-layout=fhs --with-library-combo=ng-gnu-gnu || exit
make install || exit

cd /base || exit
. /usr/share/GNUstep/Makefiles/GNUstep.sh
./configure --disable-nsurlsession --disable-tls --disable-xml \
    --disable-zeroconf || exit
make -j"$(nproc)" debug=no || exit
make install debug=no strip=yes DESTDIR=/out || exit
rm -r /out/usr/bin /out/usr/share || exit
EOF

FROM base

COPY --from=packages /rootfs/usr /usr
COPY --from=gnustep /out/usr /usr

RUN echo -DGS_SUPPRESS_NON_PORTABLE_CODE_WARNINGS -fblocks \
    -fconstant-string-class=NSConstantString -fexceptions \
    -fobjc-runtime=gnustep-2.2 -lgnustep-base -lobjc > /usr/bin/clang.cfg
