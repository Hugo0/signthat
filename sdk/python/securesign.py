"""SecureSign SDK — generate signing URLs for Ethereum payloads."""

import base64
import hashlib
import json
from typing import Any

DEFAULT_BASE_URL = "https://dweb.link/ipfs/bafkreidnu77cipf5gbt62xgtzk6i5usynutyhtrin2rizrfo6mkmd4riyy"


def _base64url_encode(data: bytes) -> str:
    """Base64url encode without padding."""
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _compute_checksum(base64url_payload: str) -> str:
    """First 6 hex chars of SHA-256 of the base64url payload string."""
    return hashlib.sha256(base64url_payload.encode("ascii")).hexdigest()[:6]


def generate_signing_url(
    format: str,
    payload: dict[str, Any] | str,
    *,
    base_url: str = DEFAULT_BASE_URL,
    checksum: bool = True,
) -> str:
    """Generate a SecureSign URL for a signing payload.

    Args:
        format: Signing format — "712" (EIP-712), "tx" (transaction).
        payload: The signing payload (dict or JSON string).
        base_url: Override the base URL (for local dev or custom IPFS gateway).
        checksum: Append a 6-char checksum for URL integrity (default True).

    Returns:
        URL string like "https://.../#712/eyJ...abc123"
    """
    if isinstance(payload, dict):
        json_str = json.dumps(payload, separators=(",", ":"))
    else:
        json_str = payload

    encoded = _base64url_encode(json_str.encode("utf-8"))
    if checksum:
        cs = _compute_checksum(encoded)
        return f"{base_url}/#{format}/{encoded}.{cs}"
    return f"{base_url}/#{format}/{encoded}"


def decode_signing_url(url: str) -> tuple[str, dict[str, Any]]:
    """Decode a SecureSign URL back into format + payload.

    Verifies checksum if present.

    Returns:
        Tuple of (format, payload_dict).

    Raises:
        ValueError: If checksum is present but doesn't match.
    """
    fragment = url.split("#", 1)[1]
    format_str, raw = fragment.split("/", 1)

    # Strip and verify checksum if present
    encoded = raw
    if "." in raw:
        parts = raw.rsplit(".", 1)
        if len(parts[1]) == 6:
            encoded, cs = parts
            expected = _compute_checksum(encoded)
            if cs != expected:
                raise ValueError(f"Checksum mismatch: expected {expected}, got {cs}")

    # Re-add padding
    padded = encoded + "=" * (4 - len(encoded) % 4) if len(encoded) % 4 else encoded
    decoded = base64.urlsafe_b64decode(padded).decode("utf-8")
    return format_str, json.loads(decoded)


def validate_tx_payload(payload: dict) -> bool:
    """Validate a transaction payload has required fields."""
    if not isinstance(payload.get("to"), str) or not payload["to"].startswith("0x"):
        return False
    if not isinstance(payload.get("chainId"), int):
        return False
    return True
