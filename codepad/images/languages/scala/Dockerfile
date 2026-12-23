# syntax=docker/dockerfile:1

FROM debian AS scala

# like kotlinc, we need to compile to native code with GraalVM for acceptable
# performance

ADD --checksum=sha256:d8e6edf0009bb5d70c6a670eb030d36aa804795427306434c0f7f63c01435307 \
    https://github.com/graalvm/graalvm-ce-builds/releases/download/graal-25.6.5.1/graalvm-community-jdk-25i6-25.0.5.1_linux-aarch64_bin.tar.gz \
    /graalvm.tar.gz
ADD --checksum=sha256:dd352acf3b66d166252ac027dfd9e4a29f33ca9fb1c16494476b58ca9d64b67c \
    https://github.com/scala/scala3/releases/download/3.10.1/scala3-3.10.1-aarch64-pc-linux.tar.gz \
    /scala.tar.gz
ADD --checksum=sha256:4815e6cd1a0b743bea5634df367cf5a2b2d616ed77ea6ca0deffbc1571f2bdd8 \
    https://github.com/scala/scala3/archive/refs/tags/3.10.1.tar.gz \
    /source.tar.gz

RUN << 'EOF'
apt-get install -y --no-install-recommends gcc libc6-dev zlib1g-dev || exit

mkdir -p /graalvm /scala /source /out/lib /compiler || exit
tar -xzf /graalvm.tar.gz -C /graalvm --strip-components=1 || exit
tar -xzf /scala.tar.gz -C /scala --strip-components=1 || exit
tar -xzf /source.tar.gz -C /source --strip-components=1 --wildcards '*/tests' || exit

cd /scala/maven2 || exit
cp org/scala-lang/scala-library/*/*.jar /out/lib/scala-library.jar || exit
cp org/scala-lang/scala3-compiler_3/*/*.jar org/scala-lang/scala3-interfaces/*/*.jar \
    org/scala-lang/tasty-core_3/*/*.jar org/ow2/asm/*/*/*.jar \
    org/scala-sbt/*/*/*.jar /compiler || exit
EOF

RUN << 'EOF'
mkdir /train || exit
cd /train || exit

# nobody publishes reflection metadata for scalac, so we have to record it
# ourselves...
cat > Train.java << 'JAVA' || exit
import java.nio.file.*;

void main(String[] args) throws Exception {
    for (var line : Files.readAllLines(Path.of(args[0]))) {
        try {
            dotty.tools.dotc.Main.process(line.split(" "));
        } catch (Throwable e) {
            System.err.println(line + ": " + e);
        }
    }
}
JAVA

n=0
for file in $(ls /source/tests/run/*.scala | sed -n '0~5p') $(ls /source/tests/neg/*.scala | sed -n '0~8p')
do
    n=$((n + 1))
    case $((n % 4)) in
        0) options="-explain -Wall" ;;
        1) options="-deprecation -feature" ;;
        *) options="-color:never" ;;
    esac
    echo "-classpath /out/lib/scala-library.jar $options -d /train/$n.jar $file"
done > list

/graalvm/bin/java -agentlib:native-image-agent=config-output-dir=/resources/META-INF/native-image/scala \
    -cp "/compiler/*:/out/lib/*" Train.java list > /dev/null 2>&1 || exit

/graalvm/bin/native-image -Os \
    -H:+AddAllCharsets \
    -H:+UnlockExperimentalVMOptions \
    -H:+AllowJRTFileSystem \
    --enable-native-access=ALL-UNNAMED \
    --sun-misc-unsafe-memory-access=allow \
    -cp "/compiler/*:/out/lib/*:/resources" \
    -o /out/scalac dotty.tools.dotc.Main || exit
EOF

FROM base

COPY --from=scala /out /usr/lib/scala

COPY --chmod=755 <<'EOF' /usr/bin/scalac
#!/bin/sh
export LANG="${LANG:-C.UTF-8}"
exec /usr/lib/scala/scalac -Djava.home=/usr/lib/openjdk \
    -classpath /usr/lib/scala/lib/scala-library.jar "$@"
EOF

COPY --chmod=755 <<'EOF' /usr/bin/scala
#!/bin/sh
jar=$1
shift

# scalac never writes Main-Class, so look for a class with main(String[]).
# This is fragile, but the risk seems low and usability is good.
for class in $(unzip -l "$jar" | sed -n 's/.* \([^$ ]*\)\.class$/\1/p')
do
    test "$(
        unzip -p "$jar" "$class.class" | tr -c ' -~' '\n' |
            grep -xE 'main|\(\[Ljava/lang/String;\)V' | sort -u | wc -l
    )" = 2 || continue
    main=$(echo "$class" | tr / .)
    break
done
test -n "$main" || {
    echo "error: no main method found" >&2
    exit 1
}
lib=/usr/lib/scala/lib
exec java -XX:AOTCache=/usr/lib/scala/scala.aot \
    -cp "$lib/warmup.jar:$lib/scala-library.jar:$jar" "$main" "$@"
EOF

RUN << 'EOF'
cd /tmp || exit

cat > warmup.scala << 'SCALA' || exit
package codepad.warmup

case class Point(x: Int, y: Int)

@main def warmup(): Unit =
  println((0 to 2).map(i => Point(i, i)).filter(_.x > 0).mkString(","))
  println(f"${1}%d ${Map("a" -> 1)}%s")
SCALA

lib=/usr/lib/scala/lib
scalac -d $lib/warmup.jar warmup.scala || exit
touch -d @0 $lib/*.jar || exit

# JVM only uses the AOT cache if the class path starts with the same jars it was
# trained on. Keep the -cp list in sync with /usr/bin/scala.
/usr/lib/openjdk/bin/java -XX:+UseSerialGC -XX:TieredStopAtLevel=1 \
    -XX:AOTCacheOutput=/usr/lib/scala/scala.aot \
    -cp $lib/warmup.jar:$lib/scala-library.jar codepad.warmup.warmup || exit
rm -rf /tmp/* || exit
EOF
