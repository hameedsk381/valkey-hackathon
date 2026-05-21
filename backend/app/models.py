from datetime import datetime
from enum import Enum
from pydantic import BaseModel, Field


class KeyStatus(str, Enum):
    active = "active"
    revoked = "revoked"


class LogStatus(str, Enum):
    success = "success"
    blocked = "blocked"


class ApiKeyOut(BaseModel):
    id: str
    name: str
    keyPrefix: str
    tenant: str
    rateLimitReq: int
    rateLimitTokens: int
    model: str
    status: KeyStatus
    created: str


class ApiKeyCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    tenant: str = Field(min_length=1, max_length=80)
    rateLimitReq: int = Field(default=60, ge=1, le=100_000)
    rateLimitTokens: int = Field(default=3000, ge=1, le=100_000_000)
    model: str = Field(default="openai/gpt-4o", min_length=1, max_length=120)


class ApiKeyCreated(BaseModel):
    key: ApiKeyOut
    secret: str


class TrafficLogOut(BaseModel):
    id: str
    timestamp: str
    tenantId: str
    apiKey: str
    model: str
    promptTokens: int
    completionTokens: int
    totalTokens: int
    cost: float
    status: LogStatus
    reason: str | None = None


class UsagePoint(BaseModel):
    time: str
    tokens: int
    requests: int


class ModelCost(BaseModel):
    name: str
    cost: float


class MetricsOut(BaseModel):
    totalTokens: int
    totalCost: float
    requests: int
    blockedRequests: int
    usage: list[UsagePoint]
    modelCosts: list[ModelCost]


class ProviderSettingOut(BaseModel):
    provider: str
    label: str
    enabled: bool
    apiKeyConfigured: bool
    apiKeyPreview: str | None = None
    apiBase: str | None = None
    modelExamples: list[str]


class ProviderSettingUpdate(BaseModel):
    enabled: bool = True
    apiKey: str | None = Field(default=None, max_length=500)
    apiBase: str | None = Field(default=None, max_length=300)


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatCompletionRequest(BaseModel):
    model: str = "openai/gpt-4o"
    messages: list[ChatMessage]
    max_tokens: int = Field(default=256, ge=1, le=4096)
    temperature: float = Field(default=0.7, ge=0, le=2)
