# syntax=docker/dockerfile:1

FROM debian AS kotlin

# interpreted kotlinc is too slow, so we recompile it to native aarch64 with
# GraalVM

ADD --checksum=sha256:d8e6edf0009bb5d70c6a670eb030d36aa804795427306434c0f7f63c01435307 \
    https://github.com/graalvm/graalvm-ce-builds/releases/download/graal-25.6.5.1/graalvm-community-jdk-25i6-25.0.5.1_linux-aarch64_bin.tar.gz \
    /graalvm.tar.gz
ADD --checksum=sha256:ff0bcccc659b6dfd1ad7a8c9cef875271ebd1480c6a29b734cd5000e274b480d \
    https://github.com/JetBrains/kotlin/releases/download/v2.5.0/kotlin-compiler-graalvm-native-image-linux-x86_64-2.5.0.tar.gz \
    /kotlin.tar.gz
ADD --checksum=sha256:1213beecfc30262b003ea3453613ebb2b4b71d032ce3c64097f408672d50b5e2 \
    https://raw.githubusercontent.com/JetBrains/kotlin/v2.5.0/prepare/compiler-native-image/resources/META-INF/native-image/org/jetbrains/kotlin/kotlin-compiler-embeddable/reachability-metadata.json \
    /resources/META-INF/native-image/kotlin/reachability-metadata.json

RUN << 'EOF'
apt-get install -y --no-install-recommends gcc libc6-dev zlib1g-dev || exit

mkdir -p /graalvm /kotlin /out || exit
tar -xzf /graalvm.tar.gz -C /graalvm --strip-components=1 || exit
tar -xzf /kotlin.tar.gz -C /kotlin --strip-components=1 || exit

# flags from prepare/compiler-native-image/build.gradle.kts in the Kotlin repo
/graalvm/bin/native-image -Os \
    -H:+AddAllCharsets \
    -H:+UnlockExperimentalVMOptions \
    -H:+AllowJRTFileSystem \
    --enable-native-access=ALL-UNNAMED \
    --sun-misc-unsafe-memory-access=allow \
    --add-opens java.base/java.lang=ALL-UNNAMED \
    --add-opens java.base/java.io=ALL-UNNAMED \
    --add-opens java.base/java.nio=ALL-UNNAMED \
    --add-opens java.base/sun.nio.ch=ALL-UNNAMED \
    --add-opens java.desktop/javax.swing=ALL-UNNAMED \
    -cp "/kotlin/lib/*:/resources" \
    -o /out/kotlinc org.jetbrains.kotlin.cli.jvm.K2JVMCompiler || exit

mkdir /out/lib || exit
cd /kotlin/lib || exit
cp annotations.jar kotlin-reflect.jar kotlin-script-runtime.jar kotlin-stdlib.jar \
    kotlinx-coroutines-core-jvm.jar /out/lib || exit
EOF

FROM base

COPY --from=kotlin /out /usr/lib/kotlin

COPY --chmod=755 <<'EOF' /usr/bin/kotlinc
#!/bin/sh
export LANG="${LANG:-C.UTF-8}"
exec /usr/lib/kotlin/kotlinc -Djava.home=/usr/lib/openjdk -Dkotlin.home=/usr/lib/kotlin \
    -cp /usr/lib/kotlin/lib/kotlinx-coroutines-core-jvm.jar "$@"
EOF

COPY --chmod=755 <<'EOF' /usr/bin/kotlin
#!/bin/sh
jar=$1
shift
main=$(unzip -p "$jar" META-INF/MANIFEST.MF | tr -d '\r' | sed -n 's/^Main-Class: //p')
test -n "$main" || {
    echo "error: no main function found" >&2
    exit 1
}

lib=/usr/lib/kotlin/lib
exec java -XX:AOTCache=/usr/lib/kotlin/kotlin.aot \
    -cp "$lib/warmup.jar:$lib/kotlin-stdlib.jar:$lib/kotlin-reflect.jar:$lib/kotlinx-coroutines-core-jvm.jar:$jar" \
    "$main" "$@"
EOF

RUN << 'EOF'
cd /tmp || exit

cat > warmup.kt << 'KOTLIN' || exit
package codepad.warmup

import kotlinx.coroutines.*

data class Point(val x: Int, val y: Int)

fun main() = runBlocking {
    println((0..2).map { async { Point(it, it) } }.awaitAll().joinToString())
    println("%d %s".format(1, mapOf("a" to 1)))
}
KOTLIN

lib=/usr/lib/kotlin/lib
kotlinc -d $lib/warmup.jar warmup.kt || exit
touch -d @0 $lib/*.jar || exit

# JVM only uses the AOT cache if the class path starts with the same jars it was
# trained on. Keep the -cp list in sync with /usr/bin/kotlin.
/usr/lib/openjdk/bin/java -XX:+UseSerialGC -XX:TieredStopAtLevel=1 \
    -XX:AOTCacheOutput=/usr/lib/kotlin/kotlin.aot \
    -cp $lib/warmup.jar:$lib/kotlin-stdlib.jar:$lib/kotlin-reflect.jar:$lib/kotlinx-coroutines-core-jvm.jar \
    codepad.warmup.WarmupKt || exit

rm -rf /tmp/* || exit
EOF
