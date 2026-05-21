# AI Rate Limit + Usage Metering Platform
**Codename:** TokenGuard  
**Category:** AI Infrastructure / SaaS / API Governance  
**Core Tech:** Valkey + FastAPI + PostgreSQL + Next.js

---

# 1. Overview

TokenGuard is an AI middleware platform that acts as a proxy between applications and LLM providers (OpenAI, Anthropic, Ollama, local models).

It provides:

- AI-specific rate limiting
- Token usage metering
- Cost tracking
- Team quotas
- Abuse prevention
- API key governance
- Real-time analytics
- Multi-provider routing

It solves the growing issue of uncontrolled LLM spend and poor governance in AI SaaS systems.

---

# 2. Problem Statement

AI companies face challenges such as:

- Uncontrolled token consumption
- Expensive LLM bills
- No tenant-level governance
- Lack of usage visibility
- Weak API key controls
- Traffic abuse / bot loops
- Hard billing calculations
- Poor per-model cost tracking

Traditional API gateways are not AI-native.

TokenGuard becomes **"Cloudflare + Stripe for AI APIs."**

---

# 3. Goals

## Primary Goals
- Enforce request limits
- Enforce token quotas
- Track usage
- Estimate AI cost
- Detect abuse
- Provide analytics
- Support multiple providers

## Secondary Goals
- Forecast spend
- Budget shutdown
- Alerting
- Enterprise governance

---

# 4. Users

## Target Users
- AI SaaS startups
- LLM application builders
- Enterprise AI teams
- API platform providers
- Multi-tenant AI systems

---

# 5. Core Features

---

## 5.1 API Gateway Proxy

Applications call TokenGuard instead of direct LLM providers.

Flow:

Client App → TokenGuard → LLM Provider → Response

Supported providers:
- OpenAI
- Anthropic
- Ollama
- Local LLM
- Gemini
- Azure OpenAI

---

## 5.2 AI Rate Limiting

Rate limiting by:

- User
- Team
- API key
- IP
- Model

Examples:
- 100 req/min
- 5,000 tokens/hour
- 1M tokens/month

Valkey stores counters.

---

## 5.3 Token Usage Metering

Track:

- Prompt tokens
- Completion tokens
- Total tokens
- Cost
- Model
- Tenant

Example event:

```json
{
  "tenant_id": "t_123",
  "user_id": "u_01",
  "model": "gpt-4o",
  "prompt_tokens": 420,
  "completion_tokens": 900,
  "total_tokens": 1320,
  "cost": 0.012
}