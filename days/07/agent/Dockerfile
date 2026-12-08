FROM python:3.15.2-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY days/07/agent/src/ ./src/
COPY days/07/agent/tests/ ./tests/
RUN python -m unittest discover -s tests -v
USER 65532:65532
ENTRYPOINT ["python", "src/main.py"]
