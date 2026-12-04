# DocCerto

## Overview
DocCerto is a multi-tenant SaaS that automates the intake, quality-check, and compliance of B2B documents (IDs, utility bills, contracts, etc.). It blocks blurred images, expired PDFs, password-protected files, and mismatched tax IDs on both client and server, delivering a ZIP package with a signed audit certificate.

## Tech Stack
- **Backend**: FastAPI, Pydantic Settings, SQLModel (PostgreSQL/SQLite), Pillow, numpy, pypdf, fpdf2
- **Frontend**: Next.js 14 (React 18), Tailwind CSS, TypeScript, HTML5 Canvas for client‑side image forensics
- **Containerisation**: Docker Compose (prod & dev), Caddy (optional)
- **Auth**: JWT (HS256)
- **Payments**: MercadoPago integration (optional)
- **Testing**: Pytest, FastAPI TestClient

## Architecture & Core Features
- **Dual‑Barrier Validation**: Client‑side (<300 ms) image analysis using Canvas + Pillow; server‑side deterministic validators for image sharpness, illumination, PDF structure, tax‑id checksum.
- **Multi‑Tenant Isolation**: Separate schema per tenant, slug‑based routing, tenant‑specific storage directory.
- **Audit Trail & LGPD Purge**: ValidationAttemptLog records, automated purge service, SHA‑256 hash in audit PDF generated with fpdf2.
- **Deterministic Sample Docs**: `scripts/generate_test_docs.py` creates reproducible valid/invalid documents for testing.
- **Extensible Playbooks**: Business‑specific validation rules stored in `playbook_templates` and `requirement_rules`.

## Quick Start (Docker)
```bash
git clone <repo-url>
cd doccerto
docker compose up --build   # backend on 8000, frontend on 3000
```
Visit `http://localhost:3000`, create a demo tenant, and upload sample files from `sample_docs/`.

## Development
```bash
# Backend
cd backend
pip install -r requirements.txt
uvicorn app.main:create_app --reload

# Frontend
cd frontend
npm install
npm run dev
```
Environment variables are defined in `.env.example`; override with `.env` for local development.

## Testing
```bash
cd backend
pytest -q
```

## License
MIT