"""The questions that came with a paid report stay on that report (docs/21).

Each paid report comes with its own chat questions, asked while that report is open. The
backend decides whether a question is one of those: it answers "paid" when the AI service takes
the question up (app/usage.py). For such a run, `report_chat_middleware` adds a short note to the
system prompt, so the guide answers about the report on the page and kindly declines anything
else, and the follow-up buttons stay on the report too.

The flag comes from the backend's answer, never from the page, so a browser cannot switch it
off. Free questions get no note: they may be about anything the site covers.
"""

import contextvars
from collections.abc import Awaitable, Callable
from typing import Any

from langchain.agents.middleware import ModelRequest, ModelResponse, wrap_model_call
from langchain_core.messages import SystemMessage

_on: contextvars.ContextVar[bool] = contextvars.ContextVar("sidera_report_chat", default=False)

REPORT_NOTE = (
    "# This chat is for one report\n\n"
    "The person is asking with the questions that came with the full report open on the page "
    "(the page context shows it). Answer only about that report: its chart or match, what it "
    "says, and what it means for the people in it. If they ask about anything else (another "
    "chart or match, today's nakath, a general question), do not answer it. Say kindly, in one "
    "or two sentences, that these questions are for this report, and that they can ask about "
    "other things with the free questions on the site's other pages. Any follow-up questions "
    "you suggest are about this report."
)


def set_report_chat(on: bool) -> contextvars.Token[bool]:
    """Marks the run in progress as a report's question, or not. Reset with the token."""
    return _on.set(on)


def reset_report_chat(token: contextvars.Token[bool]) -> None:
    _on.reset(token)


def in_report_chat() -> bool:
    return _on.get()


@wrap_model_call
async def report_chat_middleware(
    request: ModelRequest[Any],
    handler: Callable[[ModelRequest[Any]], Awaitable[ModelResponse[Any]]],
) -> ModelResponse[Any]:
    """Adds the report note to the end of the system prompt for a report's question."""
    if not in_report_chat():
        return await handler(request)
    base = request.system_prompt
    content = f"{base}\n\n{REPORT_NOTE}" if base else REPORT_NOTE
    return await handler(request.override(system_message=SystemMessage(content=content)))
