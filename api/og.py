"""Static OG image for SecureSign social previews."""

OG_SVG = """<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0.5" y2="1">
      <stop offset="0%" stop-color="#181614"/>
      <stop offset="100%" stop-color="#141210"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.35" cy="0.2" r="0.5">
      <stop offset="0%" stop-color="#C8A97E" stop-opacity="0.05"/>
      <stop offset="100%" stop-color="#C8A97E" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <!-- Background -->
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#glow)"/>
  <rect x="0" y="0" width="1200" height="630" fill="none" stroke="#2A2520" stroke-width="2"/>

  <!-- Brass seal -->
  <circle cx="100" cy="120" r="32" fill="none" stroke="#C8A97E" stroke-width="2.5"/>
  <circle cx="100" cy="120" r="25" fill="none" stroke="#C8A97E" stroke-width="1" opacity="0.35"/>
  <path d="M87 120 L96 129 L113 108" stroke="#C8A97E" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>

  <!-- Title -->
  <text x="152" y="130" font-family="Georgia, 'Times New Roman', serif" font-size="42" font-weight="700" fill="#C8A97E">SecureSign</text>

  <!-- Hero tagline -->
  <text x="72" y="210" font-family="Georgia, 'Times New Roman', serif" font-size="32" font-weight="700" fill="#E8E2D6">Review &amp; sign Ethereum</text>
  <text x="72" y="255" font-family="Georgia, 'Times New Roman', serif" font-size="32" font-weight="700" fill="#E8E2D6">payloads via URL</text>

  <!-- Divider -->
  <line x1="72" y1="290" x2="380" y2="290" stroke="#C8A97E" stroke-width="1" opacity="0.3"/>

  <!-- Audience -->
  <text x="72" y="340" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" font-size="18" fill="#8C8578">For AI agents, automated systems,</text>
  <text x="72" y="368" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" font-size="18" fill="#8C8578">DeFi protocols, and developers.</text>

  <!-- Feature list with left accent bars -->
  <rect x="72" y="410" width="3" height="22" fill="#C8A97E"/>
  <text x="88" y="428" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" font-size="17" fill="#E8E2D6">EIP-712 typed data signing</text>

  <rect x="72" y="445" width="3" height="22" fill="#C8A97E"/>
  <text x="88" y="463" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" font-size="17" fill="#E8E2D6">Transaction broadcast</text>

  <rect x="72" y="480" width="3" height="22" fill="#C8A97E"/>
  <text x="88" y="498" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" font-size="17" fill="#E8E2D6">Smart decoding · URL checksums · Zero trust</text>

  <!-- Stats line -->
  <text x="72" y="570" font-family="Menlo, 'Courier New', monospace" font-size="14" fill="#8C8578">45 KB · No Backend · IPFS-Hosted · Open Source</text>

  <!-- Domain -->
  <text x="1128" y="570" font-family="Menlo, 'Courier New', monospace" font-size="13" fill="#C8A97E" text-anchor="end" opacity="0.5">securesign.xyz</text>
</svg>"""
