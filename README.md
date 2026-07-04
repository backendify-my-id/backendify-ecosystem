# Backendify Ecosystem

A high-performance, enterprise-grade microservice ecosystem with decentralized architectures, built in Go and Next.js.

## Ecosystem Architecture

This workspace is structured as a monorepo containing:
- **`apps/`**: Next.js-based client and administration portals.
- **`services/`**: Independent, decoupled backend microservices built in Go.
- **`docker-compose.yml`**: Local orchestration for services, databases, and message brokers.

### Key Components

```mermaid
graph TD
    Client[Customer Portal] -->|HTTP/gRPC| Gateway[GoCEG Gateway]
    Admin[Admin Dashboard] -->|HTTP/gRPC| Gateway
    Gateway -->|Verify Token| IdP[Identity Provider]
    Gateway -->|Route| Storage[Storage Gateway]
    Gateway -->|Route| Payment[Payment Gateway]
    
    Storage -->|Object Storage| MinIO[(MinIO S3)]
    Payment -->|Webhook / API| Midtrans[Midtrans / Bank APIs]
    
    subgraph Shared Modules
        Config[config]
        Logger[logger]
    end
    
    IdP -.->|import| Shared
    Storage -.->|import| Shared
    Payment -.->|import| Shared
    Gateway -.->|import| Shared
```

---

## Folder Structure

```
backendify-ecosystem/
│
├── .github/workflows/          # CI/CD pipelines (Docker build, deploy)
├── docker-compose.yml          # Local orchestration for the entire ecosystem
├── README.md                   # Project documentation
│
├── apps/                       # Frontend applications
│   ├── admin-dashboard/        # Next.js (Internal admin dashboard)
│   └── customer-portal/        # Next.js (Customer portal)
│
└── services/                   # Backend Microservices (Go Modules)
    ├── goceg-gateway/          # Go-Core Enterprise API Gateway
    ├── identity-provider/      # IdP Service (OAuth2 / OIDC, JWT)
    ├── storage-gateway/        # Storage Gateway (S3/MinIO Integration)
    ├── payment-gateway/        # Payment & Callback Gateway (Midtrans Integration)
    └── shared/                 # Shared internal utilities (config, logger)
```

---

## Getting Started

### Prerequisites
- [Go 1.21+](https://go.dev/dl/)
- [Node.js 18+](https://nodejs.org/)
- [Docker & Docker Compose](https://www.docker.com/)

### Running Databases & Infrastructure
Initialize the supporting services (PostgreSQL, Redis, MinIO) locally:
```bash
docker compose up -d
```

### Running Backend Services
To run any backend microservice, navigate to its directory under `services/` and run:
```bash
go run cmd/main.go
```

### Running Frontend Applications
To run any client application, navigate to its directory under `apps/` and run:
```bash
npm install
npm run dev
```
