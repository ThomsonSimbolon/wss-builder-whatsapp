# ── Stage 1: Build ──────────────────────────────────────────────────────────
FROM golang:alpine AS builder

WORKDIR /app

# Install git (needed by some Go modules)
RUN apk add --no-cache git

# Cache dependency downloads separately from source
COPY go.mod go.sum ./
RUN go mod download

# Copy source and build pure Go binary
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /app/server ./cmd/server

# ── Stage 2: Runtime ─────────────────────────────────────────────────────────
FROM alpine:3.20

WORKDIR /app

# ca-certificates for TLS (whatsmeow needs it), tzdata for correct timezone
RUN apk add --no-cache ca-certificates tzdata

# Create data directory for persistent whatsmeow SQLite database session
RUN mkdir -p /app/data

COPY --from=builder /app/server .

ENV WHATSMEOW_DB_PATH=/app/data/whatsmeow.db

EXPOSE 8080

VOLUME ["/app/data"]

ENTRYPOINT ["/app/server"]
