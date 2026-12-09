FROM ghcr.io/graalvm/jdk-community:25
USER root
WORKDIR /app
COPY days/09/agent/src/ ./src/
COPY days/09/agent/tests/ ./tests/
RUN mkdir classes && javac -d classes src/*.java tests/*.java
RUN java -XX:ActiveProcessorCount=1 -XX:-UsePerfData -Xmx256m -ea -cp classes AppTest
USER 65532:65532
ENTRYPOINT ["java","-XX:ActiveProcessorCount=1","-XX:-UsePerfData","-Xmx256m","-cp","classes","App"]
