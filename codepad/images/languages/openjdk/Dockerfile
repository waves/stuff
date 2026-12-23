# syntax=docker/dockerfile:1

FROM eclipse-temurin:25-jdk@sha256:a3004be8af9de358fb952d3535a3c3475d16d32430b9dff29f91a6fb8f9c8677 AS jdk

RUN << 'EOF'
apt-get update || exit
apt-get install -y --no-install-recommends binutils || exit

jlink \
    --add-modules java.se,jdk.compiler,jdk.crypto.ec,jdk.httpserver,jdk.jfr,jdk.management,jdk.unsupported,jdk.zipfs \
    --strip-debug --no-header-files --no-man-pages --compress zip-0 \
    --output /out/usr/lib/openjdk || exit
EOF

COPY --chmod=755 <<'EOF' /out/usr/bin/java
#!/bin/sh
export LANG="${LANG:-C.UTF-8}"
exec /usr/lib/openjdk/bin/java -XX:+UseSerialGC -XX:TieredStopAtLevel=1 \
    -XX:MaxRAMPercentage=50 -XX:AOTCache=/usr/lib/openjdk/java.aot \
    -Xlog:disable -Xlog:all=warning:stderr "$@"
EOF

FROM base

COPY --from=debian /usr/lib/locale/C.utf8 /usr/lib/locale/C.utf8
COPY --from=jdk /out/usr /usr

RUN << 'EOF'
# NOTE: the AOT cache is keyed on mtimes, which mkfs zeroes
touch -d @0 /usr/lib/openjdk/lib/modules || exit

cd /tmp || exit

cat > Main.java << 'JAVA' || exit
import java.util.stream.*;

record Point(int x, int y) {}

void main() {
    IO.println(IntStream.range(0, 3).mapToObj(i -> new Point(i, i)).toList());
    System.out.printf("%s%n", Map.of("a", 1));
}
JAVA

/usr/lib/openjdk/bin/java -XX:+UseSerialGC -XX:TieredStopAtLevel=1 \
    -XX:AOTCacheOutput=/usr/lib/openjdk/java.aot Main.java || exit
rm -rf /tmp/* || exit
EOF
