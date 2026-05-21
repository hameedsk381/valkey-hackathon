MODEL_PRICING_PER_1K = {
    "openai/gpt-4o": {"input": 0.005, "output": 0.015},
    "openai/gpt-3.5-turbo": {"input": 0.0005, "output": 0.0015},
    "anthropic/claude-3-5-sonnet-20241022": {"input": 0.003, "output": 0.015},
    "ollama/llama3": {"input": 0.0, "output": 0.0},
}


def estimate_tokens(text: str) -> int:
    return max(1, len(text) // 4)


def estimate_cost(model: str, prompt_tokens: int, completion_tokens: int) -> float:
    pricing = MODEL_PRICING_PER_1K.get(model, {"input": 0.001, "output": 0.002})
    cost = (prompt_tokens / 1000 * pricing["input"]) + (completion_tokens / 1000 * pricing["output"])
    return round(cost, 6)
