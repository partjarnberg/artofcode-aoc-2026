FROM ghcr.io/graalvm/native-image-community:25i6-ol9 AS build
WORKDIR /workspace
COPY gradlew settings.gradle build.gradle gradle.properties ./
COPY gradle/ gradle/
COPY days/01/manual/ days/01/manual/
RUN chmod +x gradlew && ./gradlew --no-daemon -Pday=01 :day01:test :day01:installDist
RUN mkdir -p /out && native-image --no-fallback -march=compatibility \
    -cp "days/01/manual/build/install/day01/lib/*" \
    -o /out/solution App

# Match the builder's glibc on both arm64 and amd64. No JVM is needed at runtime.
FROM oraclelinux:9-slim
RUN microdnf install -y zlib libstdc++ && microdnf clean all
WORKDIR /app
COPY --from=build /out/solution ./solution
USER 10001:10001
ENTRYPOINT ["/app/solution"]
