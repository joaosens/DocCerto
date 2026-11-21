.PHONY: setup seed test build dev docker-up

setup:
	uv venv backend/.venv --python 3.12
	uv pip install --python backend/.venv/Scripts/python.exe -r backend/requirements.txt
	cd frontend && npm install

seed:
	backend/.venv/Scripts/python.exe scripts/generate_test_docs.py

test:
	backend/.venv/Scripts/pytest.exe backend/tests -v

build:
	cd frontend && npx tsc --noEmit && npm run build

dev-backend:
	cd backend && .venv/Scripts/uvicorn.exe app.main:app --reload --port 8000

dev-frontend:
	cd frontend && npm run dev

dev:
	$(MAKE) -j2 dev-backend dev-frontend

docker-up:
	docker compose up --build
