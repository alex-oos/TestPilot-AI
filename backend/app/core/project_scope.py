"""Request-local scope, also inherited by FastAPI background tasks."""
from contextvars import ContextVar

project = ContextVar("project", default=None)
memberships = ContextVar("memberships", default=None)
