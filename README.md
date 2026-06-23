# CareSync AI

Production-ready critical patient monitoring and response intelligence dashboard.

## Run locally

```bash
npm install
npm run dev
```

## Build for deployment

```bash
npm run build
npm run preview
```

## Backend

```bash
pip install -r requirements.txt
uvicorn backend.main:app --host 0.0.0.0 --port 8000
```

## Environment

Copy `.env.example` to `.env.local` and update values required by your deployment.
