# ── Stage 1: Build ──────────────────────────────────────────────────────────
FROM golang:1.25-alpine AS builder

WORKDIR /app

# Install git (needed by some Go modules like whatsmeow)
RUN apk add --no-cache git

# Cache dependency downloads separately from source
COPY go.mod go.sum ./
RUN go mod download

# Copy source and build
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /app/server ./cmd/server

# ── Stage 2: Runtime ─────────────────────────────────────────────────────────
FROM alpine:3.20

WORKDIR /app

# ca-certificates for TLS (whatsmeow needs it)
RUN apk add --no-cache ca-certificates tzdata

COPY --from=builder /app/server .

# .env is mounted at runtime via docker-compose volume / env_file
EXPOSE 8080

ENTRYPOINT ["/app/server"]
