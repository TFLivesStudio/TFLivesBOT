# --- Etapa 1: compilación estática pura en Go (sin CGo) ---
FROM golang:1.26-alpine AS builder
WORKDIR /src

COPY go.mod go.sum ./
RUN go mod download

COPY cmd ./cmd
COPY internal ./internal

RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/nori ./cmd/nori \
 && CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/migrate ./cmd/migrate

# --- Etapa 2: imagen final ultra-ligera (~20 MB de imagen, ~12-25 MB RAM idle) ---
FROM alpine:3.21
RUN apk add --no-cache ca-certificates tzdata wget
WORKDIR /app

ENV PORT=3000
ENV GOMEMLIMIT=192MiB

COPY --from=builder /out/nori /app/nori
COPY --from=builder /out/migrate /app/migrate

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/health" || exit 1

CMD ["/app/nori"]
