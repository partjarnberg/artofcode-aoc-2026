FROM ghcr.io/bare-devcontainer/zig:0.15.2-bookworm@sha256:29dfb2b66b7e81d6559a7aa9119222f47a1d94a6ea69c70607301c165fede0e2
USER root
RUN mkdir -p /build
ENV ZIG_LOCAL_CACHE_DIR="/build/zig-cache"
ENV ZIG_GLOBAL_CACHE_DIR="/build/zig-global"
WORKDIR /app
COPY days/12/agent/src/ ./src/
COPY days/12/agent/tests/ ./tests/
RUN zig test -fsingle-threaded --dep solution -Mroot=tests/solution_tests.zig -Msolution=src/main.zig --cache-dir /build/zig-cache --global-cache-dir /build/zig-global && rm -rf /build/zig-*
RUN zig build-exe -fsingle-threaded -OReleaseFast -Mroot=src/main.zig -femit-bin=/app/solution --cache-dir /build/zig-cache --global-cache-dir /build/zig-global && rm -rf /build/zig-*
USER 65532:65532
ENTRYPOINT ["/app/solution"]
