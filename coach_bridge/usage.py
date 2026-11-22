"""Allowlisted subscription usage snapshots; provider/account metadata never leave this module."""

from __future__ import annotations

import math
import threading
import time
from collections.abc import Callable
from copy import deepcopy
from datetime import UTC, datetime

USAGE_TTL_SECONDS = 45


def _number(value, minimum=0, maximum=None):
    if (
        isinstance(value, bool)
        or not isinstance(value, (int, float))
        or value < minimum
        or (maximum is not None and value > maximum)
    ):
        return None
    try:
        if not math.isfinite(value):
            return None
    except OverflowError:
        return None
    return value


def _timestamp(value) -> str | None:
    value = _number(value)
    if value is None:
        return None
    try:
        return datetime.fromtimestamp(value, UTC).isoformat().replace("+00:00", "Z")
    except (ValueError, OSError, OverflowError):
        return None


def _window(value) -> dict | None:
    if not isinstance(value, dict):
        return None
    used = _number(value.get("usedPercent"), maximum=100)
    duration = _number(value.get("windowDurationMins"), minimum=1, maximum=525_960_000)
    return {
        "remaining_percent": 100 - used if used is not None else None,
        "window_minutes": duration if duration is not None and duration == int(duration) else None,
        "resets_at": _timestamp(value.get("resetsAt")),
    }


def unavailable_usage(status: str = "unavailable") -> dict:
    return {
        "status": status,
        "scope": "codex",
        "fetched_at": None,
        "stale": False,
        "ordinary_usage_allowed": None,
        "buckets": [],
    }


def normalize_usage(raw: object, fetched_at: str, models: list[dict] | None = None) -> dict:
    """Use the multi-bucket view once; its legacy mirror must not double-count quota.

    No percentages are combined, no credit balance is interpreted as a percentage,
    and invalid percentages remain unavailable rather than being clamped to 100%.
    """
    result = unavailable_usage()
    result["fetched_at"] = fetched_at
    if not isinstance(raw, dict):
        return result
    catalog = {entry["model"]: entry["display_name"] for entry in (models or [])}
    allowed = raw.get("ordinaryUsageAllowed")
    result["ordinary_usage_allowed"] = allowed if isinstance(allowed, bool) else None
    multiple = raw.get("rateLimitsByLimitId")
    entries = (
        sorted(multiple.items(), key=lambda entry: str(entry[0]))
        if isinstance(multiple, dict) and multiple
        else [(None, raw.get("rateLimits"))]
    )
    for key, value in entries[:30]:
        if not isinstance(value, dict):
            continue
        identifier = value.get("limitId") or key
        general = identifier == "codex"
        model = next(
            (
                candidate
                for candidate in (value.get("normalModelSlug"), identifier)
                if isinstance(candidate, str) and candidate in catalog
            ),
            None,
        )
        credits = value.get("credits")
        clean_credits = None
        if isinstance(credits, dict) and all(
            isinstance(credits.get(field), bool) for field in ("hasCredits", "unlimited")
        ):
            clean_credits = {
                "has_credits": credits["hasCredits"],
                "unlimited": credits["unlimited"],
            }
        primary, secondary = _window(value.get("primary")), _window(value.get("secondary"))
        individual = value.get("individualLimit")
        individual = (
            {
                "remaining_percent": _number(individual.get("remainingPercent"), maximum=100),
                "resets_at": _timestamp(individual.get("resetsAt")),
            }
            if isinstance(individual, dict)
            else None
        )
        reached = value.get("spendControlReached")
        available_credits = clean_credits and (
            clean_credits["has_credits"] or clean_credits["unlimited"]
        )
        if not any((primary, secondary, available_credits, individual, reached is True)):
            continue
        # Stable local labels prevent arbitrary provider strings, identifiers and
        # account details from leaking into the API or UI.
        result["buckets"].append(
            {
                "id": f"bucket-{len(result['buckets']) + 1}",
                "name": "Codex" if general else catalog.get(model, "Otro cupo de Codex"),
                "model": None if general else model,
                "applies_to_coach": True if general else None,
                "primary": primary,
                "secondary": secondary,
                "credits": clean_credits,
                "individual_limit": individual,
                "spend_control_reached": reached if isinstance(reached, bool) else None,
            }
        )
    if result["buckets"]:
        result["status"] = "available"
    return result


class UsageCache:
    """Short in-memory, single-flight cache. Entitlements are never persisted."""

    def __init__(self, clock: Callable = time.monotonic):
        self._clock = clock
        self._lock = threading.RLock()
        self._snapshot: tuple[int, dict] | None = None
        self._expires = 0.0
        self._revision = 0
        self._account_revision = 0

    def invalidate(self) -> None:
        # Notification handlers run on the RPC reader thread. Never take the lock
        # held while a request waits on that same reader.
        self._expires = 0.0
        self._revision += 1

    def clear_account(self) -> None:
        self._account_revision += 1
        self._snapshot = None
        self.invalidate()

    def read(self, loader: Callable, force: bool = False) -> dict:
        with self._lock:
            account_revision = self._account_revision
            saved = self._snapshot
            previous = saved[1] if saved and saved[0] == account_revision else None
            if not force and previous and self._clock() < self._expires:
                return deepcopy(previous)
            revision = self._revision
            try:
                snapshot = loader()
            except Exception:
                # An old snapshot can be useful, but never present it as current.
                snapshot = deepcopy(previous) if previous else unavailable_usage()
                snapshot["stale"] = True
            if account_revision != self._account_revision:
                return unavailable_usage()
            self._snapshot = (account_revision, snapshot)
            self._expires = self._clock() + USAGE_TTL_SECONDS if revision == self._revision else 0
            return deepcopy(snapshot)
