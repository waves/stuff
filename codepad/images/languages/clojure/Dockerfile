# syntax=docker/dockerfile:1

FROM debian AS clojure

ADD --chmod=644 --checksum=sha256:7fbd2337e34ac57cb501d1b2238ca2544535e2cd62de271d3800f8d2afcfffb7 \
    https://repo1.maven.org/maven2/org/clojure/clojure/1.12.8/clojure-1.12.8.jar \
    /jars/clojure.jar
ADD --chmod=644 --checksum=sha256:94cd99b6ea639641f37af4860a643b6ed399ee5a8be5d717cff0b663c8d75077 \
    https://repo1.maven.org/maven2/org/clojure/spec.alpha/0.5.238/spec.alpha-0.5.238.jar \
    /jars/spec.alpha.jar
ADD --chmod=644 --checksum=sha256:eb73ac08cf49ba840c88ba67beef11336ca554333d9408808d78946e0feb9ddb \
    https://repo1.maven.org/maven2/org/clojure/core.specs.alpha/0.4.74/core.specs.alpha-0.4.74.jar \
    /jars/core.specs.alpha.jar

FROM base

COPY --from=clojure /jars /usr/lib/clojure

COPY <<'EOF' /usr/lib/clojure/args
-cp /usr/lib/clojure/clojure.jar:/usr/lib/clojure/spec.alpha.jar:/usr/lib/clojure/core.specs.alpha.jar
clojure.main
EOF

COPY --chmod=755 <<'EOF' /usr/bin/clojure
#!/bin/sh
exec java -XX:AOTCache=/usr/lib/clojure/clojure.aot @/usr/lib/clojure/args "$@"
EOF

RUN << 'EOF'
touch -d @0 /usr/lib/clojure/*.jar || exit
cd /tmp || exit

echo '(ns main (:require [clojure.string :as str])) (println (str/join "," (map inc (range 3))))' \
    > main.clj || exit
/usr/lib/openjdk/bin/java -XX:+UseSerialGC -XX:TieredStopAtLevel=1 \
    -XX:AOTCacheOutput=/usr/lib/clojure/clojure.aot @/usr/lib/clojure/args main.clj || exit
rm -rf /tmp/* || exit
EOF
