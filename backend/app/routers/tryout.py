"""Tryout SKD — timed full-exam simulation (bank + attempts)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, status

from app.config import get_settings
from app.deps import CurrentUser, rate_limit, read_rate_limit
from app.llm import LLMProviderError
from app.schemas import (
    TryoutAttemptOut,
    TryoutBankOut,
    TryoutGenerateOut,
    TryoutGenerateRequest,
    TryoutSubmitRequest,
)
from app.services.feature_persona import load_feature_persona
from app.services.llm_router import resolve_active_llm
from app.services.tryout_service import TRYOUT_COMPOSITION, TryoutService

router = APIRouter(prefix="/api/tryout", tags=["tryout"])


def _not_found() -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, detail="Tryout tidak ditemukan.")


@router.get("/bank", response_model=TryoutBankOut)
async def bank(
    user: CurrentUser = Depends(read_rate_limit),
) -> TryoutBankOut:
    counts = await TryoutService(user.client).bank_counts(user.id)
    return TryoutBankOut(counts=counts, required=dict(TRYOUT_COMPOSITION))


@router.post("/bank/generate", response_model=TryoutGenerateOut)
async def generate_bank(
    payload: TryoutGenerateRequest,
    user: CurrentUser = Depends(rate_limit),
) -> TryoutGenerateOut:
    """Generate more questions for one section and add them to the bank."""
    settings = get_settings()
    try:
        llm, model = await resolve_active_llm(settings, user.client, user.id)
        persona = await load_feature_persona(user.client, "study", user_id=user.id)
        added, total = await TryoutService(user.client).generate(
            user.id, payload.section, payload.count, llm, model, persona=persona
        )
        return TryoutGenerateOut(section=payload.section, added=added, total=total)
    except LLMProviderError as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc


@router.get("", response_model=list[TryoutAttemptOut])
async def list_attempts(
    user: CurrentUser = Depends(read_rate_limit),
) -> list[TryoutAttemptOut]:
    return await TryoutService(user.client).list(user.id)


@router.post("", response_model=TryoutAttemptOut, status_code=status.HTTP_201_CREATED)
async def start_attempt(
    user: CurrentUser = Depends(rate_limit),
) -> TryoutAttemptOut:
    """Start a 100-minute full SKD tryout from the bank."""
    try:
        return await TryoutService(user.client).start(user.id)
    except ValueError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("/{attempt_id}", response_model=TryoutAttemptOut)
async def get_attempt(
    attempt_id: uuid.UUID, user: CurrentUser = Depends(read_rate_limit)
) -> TryoutAttemptOut:
    attempt = await TryoutService(user.client).get(user.id, str(attempt_id))
    if attempt is None:
        raise _not_found()
    return attempt


@router.post("/{attempt_id}/submit", response_model=TryoutAttemptOut)
async def submit_attempt(
    attempt_id: uuid.UUID,
    payload: TryoutSubmitRequest,
    user: CurrentUser = Depends(rate_limit),
) -> TryoutAttemptOut:
    try:
        return await TryoutService(user.client).submit(
            user.id, str(attempt_id), payload.answers
        )
    except KeyError as exc:
        raise _not_found() from exc
