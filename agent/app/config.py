"""Settings read from environment variables (prefix ASTRONOMIA_AGENT_), or from agent/.env.

The OpenAI key is the one exception: it is read as OPENAI_API_KEY, the name the OpenAI
client library looks for.
"""

from functools import lru_cache
from typing import Literal

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

Effort = Literal["minimal", "low", "medium", "high"]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="ASTRONOMIA_AGENT_", env_file=".env", extra="ignore"
    )

    environment: str = "development"
    log_level: str = "INFO"
    # The chat model, as provider:model. Changing model is a settings change, not a code change.
    model: str = "openai:gpt-6-luna"
    # How hard the model thinks before answering. Low keeps replies quick and cheap; the
    # engine does the hard work.
    reasoning_effort: Effort = "low"
    # How many helpers (subagents) one question may start. Each costs extra model calls.
    max_subagent_calls: int = Field(default=4, ge=0, le=10)
    # A conversation kept in memory is deleted after this many minutes without a message
    # (app/memory.py). The privacy notice states this number: change both together.
    conversation_idle_minutes: int = Field(default=30, ge=1, le=24 * 60)
    openai_api_key: SecretStr = Field(default=SecretStr(""), alias="OPENAI_API_KEY")
    # The calculation engine (the existing backend) and its staging access key, if any.
    backend_url: str = "http://localhost:8000"
    backend_access_key: SecretStr = SecretStr("")
    # When set, every request except /healthz must carry this key in X-Access-Key.
    # The frontend's chat route sends it. Empty means open, as in local runs.
    access_key: SecretStr = SecretStr("")
    # Chat limits (docs/21): the key shared with the backend (ASTRONOMIA_CHAT_KEY) and the
    # website (CHAT_KEY). When set, every chat run needs a question the backend allowed, and
    # what it cost is reported back. Required in production. Empty: no limits (local runs).
    chat_key: SecretStr = SecretStr("")
    # The free AI writing open to anyone: the explain buttons on the free pages and the AI name
    # search (app/guard.py). How many one visitor may ask for in an hour, and the whole site in
    # a day. 0 turns a limit off.
    free_ai_per_visitor_hour: int = Field(default=20, ge=0)
    free_ai_per_site_day: int = Field(default=1000, ge=0)
    # What the model costs, in US dollars per million tokens, to measure each answer's real
    # cost. Set them to the provider's current prices for `model`; they change together.
    # The defaults are gpt-6-luna's list prices as of December 2026.
    price_input: float = Field(default=0.10, ge=0)
    price_cached_input: float = Field(default=0.01, ge=0)
    price_output: float = Field(default=0.50, ge=0)


@lru_cache
def get_settings() -> Settings:
    return Settings()
