"""SecureSign SDK — generate signing URLs for Ethereum payloads."""

import base64
import json
from typing import Any

DEFAULT_BASE_URL = "https://securesign.sh"


def _base64url_encode(data: bytes) -> str:
    """Base64url encode without padding."""
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def generate_signing_url(
    format: str,
    payload: dict[str, Any] | str,
    *,
    base_url: str = DEFAULT_BASE_URL,
) -> str:
    """Generate a SecureSign URL for a signing payload.

    Args:
        format: Signing format — "712" (EIP-712), "191" (personal_sign), "tx" (transaction).
        payload: The signing payload (dict or JSON string).
        base_url: Override the base URL (for local dev or custom IPFS gateway).

    Returns:
        URL string like "https://securesign.sh/#712/eyJ..."
    """
    if isinstance(payload, dict):
        json_str = json.dumps(payload, separators=(",", ":"))
    else:
        json_str = payload

    encoded = _base64url_encode(json_str.encode("utf-8"))
    return f"{base_url}/#{format}/{encoded}"


def decode_signing_url(url: str) -> tuple[str, dict[str, Any]]:
    """Decode a SecureSign URL back into format + payload.

    Returns:
        Tuple of (format, payload_dict).
    """
    fragment = url.split("#", 1)[1]
    format_str, encoded = fragment.split("/", 1)

    # Re-add padding
    padded = encoded + "=" * (4 - len(encoded) % 4) if len(encoded) % 4 else encoded
    decoded = base64.urlsafe_b64decode(padded).decode("utf-8")
    return format_str, json.loads(decoded)
