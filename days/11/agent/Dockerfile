FROM rust:1.100.1-slim-bookworm
USER root
RUN mkdir -p /build
ENV RUST_BACKTRACE="1"
ENV RAYON_NUM_THREADS="1"
WORKDIR /app
COPY days/11/agent/src/ ./src/
COPY days/11/agent/tests/ ./tests/
RUN rustc --edition=2024 -C codegen-units=1 --test src/main.rs -o /build/test_runner && /build/test_runner --test-threads=1 && rm -f /build/test_runner
RUN rustc --edition=2024 -C codegen-units=1 -O src/main.rs -o /app/solution
USER 65532:65532
ENTRYPOINT ["/app/solution"]
