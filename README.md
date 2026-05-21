# TokenGuard

TokenGuard is an AI API gateway for rate limiting, token usage metering, cost tracking, API key governance, and request analytics.

## Stack

- Next.js dashboard on port `3000`
- FastAPI backend on port `8000`
- Valkey for fast request/token counters
- PostgreSQL for API keys, traffic logs, and metrics

## Run Everything

```bash
docker compose up --build
```

Open the dashboard at [http://localhost:3000](http://localhost:3000).

The API is available at [http://localhost:8000](http://localhost:8000), with OpenAPI docs at [http://localhost:8000/docs](http://localhost:8000/docs).

## Local Development

Start infrastructure:

```bash
docker compose up valkey postgres
```

Run the backend:

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Run the frontend:

```bash
cd frontend
npm install
npm run dev
```

## Gateway Test

Create an API key in the dashboard, then call the OpenAI-compatible endpoint:

```bash
curl -X POST http://localhost:8000/v1/chat/completions ^
  -H "Authorization: Bearer YOUR_TOKENGUARD_KEY" ^
  -H "Content-Type: application/json" ^
  -d "{\"model\":\"gpt-4o\",\"messages\":[{\"role\":\"user\",\"content\":\"hello\"}],\"max_tokens\":128}"
```

The backend enforces the key's request and token limits in Valkey, routes the request through LiteLLM, and logs usage in PostgreSQL.

## Connecting LLM Providers

TokenGuard uses LiteLLM model names. Examples:

- `openai/gpt-4o`
- `anthropic/claude-3-5-sonnet-20241022`
- `gemini/gemini-1.5-pro`
- `ollama/llama3`

Open the Providers page in the dashboard and save provider credentials there. TokenGuard stores them server-side and only shows masked keys in the browser after saving.

For local demos without provider credentials, set:

```bash
set LITELLM_MOCK=true
docker compose up --build
```
