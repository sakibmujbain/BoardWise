FROM python:3.12-slim

RUN apt-get update && \
    apt-get install -y --no-install-recommends curl && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# If a pre-downloaded Stockfish binary exists in bin/, use it; otherwise use system stockfish
RUN if [ -f bin/stockfish ]; then \
      echo "Using bundled Stockfish binary"; \
    else \
      apt-get update && apt-get install -y --no-install-recommends stockfish && \
      rm -rf /var/lib/apt/lists/*; \
    fi

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
