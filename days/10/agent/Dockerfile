FROM erlang:29.1.3.0-slim
USER root
ENV ERL_FLAGS="+S 1:1 +A 1"
ENV ERL_CRASH_DUMP="/tmp/erl_crash.dump"
WORKDIR /app
COPY days/10/agent/src/ ./src/
COPY days/10/agent/tests/ ./tests/
RUN mkdir beam && erlc -o beam src/*.erl tests/*.erl
RUN erl -noshell -pa beam -eval 'case eunit:test(solution_tests, [verbose]) of ok -> halt(0); _ -> halt(1) end.'
USER 65532:65532
ENTRYPOINT ["erl","-noshell","-pa","beam","-s","solution","main","-s","init","stop","-extra"]
