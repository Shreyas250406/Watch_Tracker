# CineTrack — Movie & Webseries Watch Tracker

Full-stack Movie & Webseries Watch Tracker deployed on **Vercel** and backed by **Supabase Database** and **Supabase Storage (S3)**, featuring a live completion progress chart, nested folder checklists, 3-dot item deletion, image uploads, and an **add-only AI API endpoint** for ChatGPT and Gemini.

## Architecture

- `frontend/` — React + Vite + TypeScript UI (`Ongoing`, `Completed`, and `Add Movie` tabs)
- `backend/` — Express + TypeScript API connecting to Supabase DB (`folders`, `movies`) & Storage (`movie-images` bucket)
- `api/index.mjs` + `vercel.json` — Vercel Serverless Function entrypoint serving `/api/*` alongside the built static frontend

## Vercel Deployment Environment Variables

Set these in your Vercel project settings:

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_BUCKET=movie-images`

## AI Add-Only API (ChatGPT & Gemini)

- **Endpoint:** `POST /api/ai/movies`
- **OpenAPI Spec:** `GET /api/ai/openapi.json`
- **Permissions:** Strictly add-only (`pending` status). Cannot edit, check off, or delete titles.

Example request:
```json
{
  "folder": "Marvel/Phase 1",
  "movies": [
    { "name": "Iron Man", "type": "movie" },
    { "name": "Loki", "type": "webseries" }
  ]
}
```
