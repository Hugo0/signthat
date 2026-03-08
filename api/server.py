"""SecureSign API — generate and decode signing URLs."""

import os
import sys
from typing import Any, Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, Field

# Add SDK to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "sdk", "python"))
from securesign import (
    DEFAULT_BASE_URL,
    decode_signing_url,
    generate_signing_url,
    validate_tx_payload,
)
from og import OG_SVG

# Load pre-rendered OG PNG (generated from SVG via cairosvg)
_OG_PNG_PATH = os.path.join(os.path.dirname(__file__), "og.png")
_OG_PNG = open(_OG_PNG_PATH, "rb").read() if os.path.exists(_OG_PNG_PATH) else None

app = FastAPI(
    title="SecureSign API",
    description="Generate and decode SecureSign URLs for Ethereum signing payloads.",
    version="0.1.0",
)

# CORS — allow all origins (payload is public by design)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Request / Response models
# ---------------------------------------------------------------------------


class GenerateRequest(BaseModel):
    format: str = Field(..., description='Signing format: "712" (EIP-712) or "tx" (transaction)')
    payload: dict[str, Any] = Field(..., description="The signing payload")
    base_url: Optional[str] = Field(None, description="Override the base URL")


class GenerateResponse(BaseModel):
    url: str
    format: str
    checksum: str


class DecodeResponse(BaseModel):
    format: str
    payload: dict[str, Any]


class HealthResponse(BaseModel):
    status: str


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(status="ok")


@app.post("/api/v1/generate", response_model=GenerateResponse)
def generate(req: GenerateRequest) -> GenerateResponse:
    if req.format not in ("712", "tx"):
        raise HTTPException(status_code=400, detail="format must be '712' or 'tx'")

    if req.format == "tx" and not validate_tx_payload(req.payload):
        raise HTTPException(
            status_code=400,
            detail="Invalid tx payload: requires 'to' (0x-prefixed string) and 'chainId' (int)",
        )

    base = req.base_url or DEFAULT_BASE_URL
    url = generate_signing_url(req.format, req.payload, base_url=base)

    # Extract checksum — last 6 chars after the final dot
    checksum = url.rsplit(".", 1)[1]

    return GenerateResponse(url=url, format=req.format, checksum=checksum)


@app.get("/api/v1/decode", response_model=DecodeResponse)
def decode(url: str = Query(..., description="SecureSign URL to decode")) -> DecodeResponse:
    try:
        fmt, payload = decode_signing_url(url)
    except (ValueError, IndexError, KeyError) as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return DecodeResponse(format=fmt, payload=payload)


@app.get("/og.png")
def og_image_png() -> Response:
    if not _OG_PNG:
        raise HTTPException(status_code=404, detail="OG image not found")
    return Response(
        content=_OG_PNG,
        media_type="image/png",
        headers={"Cache-Control": "public, max-age=86400"},
    )


@app.get("/og.svg")
def og_image_svg() -> Response:
    return Response(
        content=OG_SVG,
        media_type="image/svg+xml",
        headers={"Cache-Control": "public, max-age=86400"},
    )
