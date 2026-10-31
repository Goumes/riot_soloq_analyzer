"""Safe errors crossing the HTTP boundary, without upstream bodies or credentials."""

from __future__ import annotations


class LeagueClientError(Exception):
    def __init__(
        self, code: str, message: str, status: int = 503, *, retry_after: int | None = None
    ) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status
        self.retry_after = retry_after

    def as_dict(self) -> dict:
        return {"error": {"code": self.code, "message": self.message}}
