# Go params
GOCMD=go
GORUN=$(GOCMD) run
GOBUILD=$(GOCMD) build
GOTEST=$(GOCMD) test
GOCLEAN=$(GOCMD) clean

# Paths
ENTRYPOINT=cmd/api/main.go
BINARY_NAME=identity-provider

.PHONY: all run build test clean

all: test build

run:
	$(GORUN) $(ENTRYPOINT)

build:
	$(GOBUILD) -o bin/$(BINARY_NAME) $(ENTRYPOINT)

test:
	$(GOTEST) -v ./...

test-coverage:
	$(GOTEST) -coverprofile=coverage.out ./...
	$(GOCMD) tool cover -html=coverage.out

clean:
	$(GOCLEAN)
	rm -rf bin/
