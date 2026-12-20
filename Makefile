.PHONY: build build-linux run test vet migrate clean

build:
	go build -ldflags="-s -w" -o bin/nori ./cmd/nori
	go build -ldflags="-s -w" -o bin/migrate ./cmd/migrate

build-linux:
	CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o bin/nori ./cmd/nori
	CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o bin/migrate ./cmd/migrate

run:
	go run ./cmd/nori

migrate:
	go run ./cmd/migrate

vet:
	go vet ./...

test:
	go test -race -count=1 -v ./...

clean:
	rm -rf bin
