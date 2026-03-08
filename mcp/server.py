"""SecureSign MCP Server — generate signing URLs for AI agents."""

import os
import sys

# Add SDK to path so we can import the shared implementation.
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "sdk", "python"))

from mcp.server.fastmcp import FastMCP
from securesign import (
    DEFAULT_BASE_URL,
    decode_signing_url,
    generate_signing_url,
    validate_tx_payload,
)

mcp = FastMCP(
    "SecureSign",
    description="Generate SecureSign URLs for Ethereum signing. The human opens the URL, reviews the payload, and signs with their hardware wallet.",
)


@mcp.tool()
def generate_url(
    format: str,
    payload: dict,
    base_url: str = DEFAULT_BASE_URL,
) -> str:
    """Generate a SecureSign URL for a human to review and sign an Ethereum payload.

    The URL opens a static page where the human reviews decoded transaction details
    and signs with their hardware wallet (MetaMask, Rabby, Ledger, Trezor).
    No backend, no tracking, IPFS-hosted.

    Args:
        format: "712" for EIP-712 typed data signing, "tx" for transaction broadcast.
        payload: The signing payload.
            For 712: must have primaryType, types, domain, message.
            For tx: must have "to" (0x address), "chainId" (integer).
                    Optional: "data" (hex calldata), "value" (hex wei).
        base_url: Override the base URL (default: IPFS gateway).

    Returns:
        A SecureSign URL. Send this to the human user via chat or notification.
    """
    if format not in ("712", "tx"):
        raise ValueError(f"format must be '712' or 'tx', got '{format}'")
    return generate_signing_url(format, payload, base_url=base_url)


@mcp.tool()
def decode_url(url: str) -> dict:
    """Decode a SecureSign URL back into its format and payload.

    Verifies the checksum if present.

    Args:
        url: A SecureSign URL to decode.

    Returns:
        Dict with "format" and "payload" keys.
    """
    fmt, payload = decode_signing_url(url)
    return {"format": fmt, "payload": payload}


def main():
    mcp.run()


if __name__ == "__main__":
    main()
