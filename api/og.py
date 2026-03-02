"""Static OG image for SecureSign social previews."""

OG_SVG = """<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0.5" y2="1">
      <stop offset="0%" stop-color="#181614"/>
      <stop offset="100%" stop-color="#141210"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.4" cy="0.15" r="0.6">
      <stop offset="0%" stop-color="#C8A97E" stop-opacity="0.04"/>
      <stop offset="100%" stop-color="#C8A97E" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <!-- Background -->
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#glow)"/>

  <!-- Border -->
  <rect x="0" y="0" width="1200" height="630" fill="none" stroke="#2A2520" stroke-width="2"/>
  <!-- Top accent line -->
  <line x1="72" y1="0" x2="300" y2="0" stroke="#C8A97E" stroke-width="3"/>

  <!-- Logo: brass seal with checkmark -->
  <circle cx="100" cy="100" r="28" fill="none" stroke="#C8A97E" stroke-width="2.5"/>
  <circle cx="100" cy="100" r="22" fill="none" stroke="#C8A97E" stroke-width="1" opacity="0.4"/>
  <path d="M88 100 L96 108 L112 90" stroke="#C8A97E" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>

  <!-- Title -->
  <text x="148" y="108" font-family="Georgia, 'Times New Roman', serif" font-size="38" font-weight="700" fill="#C8A97E">SecureSign</text>

  <!-- Tagline -->
  <text x="72" y="170" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" font-size="24" fill="#8C8578">Sign Ethereum payloads via URL</text>

  <!-- Divider: thin brass line -->
  <line x1="72" y1="210" x2="420" y2="210" stroke="#C8A97E" stroke-width="1" opacity="0.3"/>

  <!-- Feature cards with left accent bar -->
  <!-- Card 1: EIP-712 -->
  <rect x="72" y="250" width="340" height="115" rx="4" fill="#1C1A17"/>
  <rect x="72" y="250" width="3" height="115" fill="#C8A97E" rx="0"/>
  <text x="96" y="288" font-family="Menlo, 'Courier New', monospace" font-size="13" fill="#C8A97E" font-weight="500">712</text>
  <text x="132" y="288" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" font-size="17" fill="#E8E2D6" font-weight="500">EIP-712 Typed Data</text>
  <text x="96" y="318" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" font-size="14" fill="#8C8578">Orders, permits, attestations</text>
  <text x="96" y="343" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" font-size="14" fill="#8C8578">Smart field decoding</text>

  <!-- Card 2: Transactions -->
  <rect x="432" y="250" width="340" height="115" rx="4" fill="#1C1A17"/>
  <rect x="432" y="250" width="3" height="115" fill="#C8A97E" rx="0"/>
  <text x="456" y="288" font-family="Menlo, 'Courier New', monospace" font-size="13" fill="#C8A97E" font-weight="500">tx</text>
  <text x="484" y="288" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" font-size="17" fill="#E8E2D6" font-weight="500">Transactions</text>
  <text x="456" y="318" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" font-size="14" fill="#8C8578">Approvals, transfers, contract calls</text>
  <text x="456" y="343" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" font-size="14" fill="#8C8578">ERC-20 decoding, chain detection</text>

  <!-- Card 3: Security -->
  <rect x="792" y="250" width="340" height="115" rx="4" fill="#1C1A17"/>
  <rect x="792" y="250" width="3" height="115" fill="#C8A97E" rx="0"/>
  <text x="816" y="288" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" font-size="17" fill="#E8E2D6" font-weight="500">Zero Trust</text>
  <text x="816" y="318" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" font-size="14" fill="#8C8578">No backend, no tracking</text>
  <text x="816" y="343" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" font-size="14" fill="#8C8578">IPFS-hosted, URL checksums</text>

  <!-- Use case row -->
  <rect x="72" y="400" width="1060" height="85" rx="4" fill="#1C1A17"/>
  <rect x="72" y="400" width="3" height="85" fill="#C8A97E" opacity="0.5" rx="0"/>
  <text x="96" y="435" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" font-size="15" fill="#8C8578">For</text>
  <text x="128" y="435" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" font-size="17" fill="#E8E2D6" font-weight="500">AI Agents</text>

  <text x="278" y="435" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" font-size="12" fill="#2A2520">&#x25CF;</text>
  <text x="298" y="435" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" font-size="17" fill="#E8E2D6" font-weight="500">Automated Systems</text>

  <text x="520" y="435" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" font-size="12" fill="#2A2520">&#x25CF;</text>
  <text x="540" y="435" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" font-size="17" fill="#E8E2D6" font-weight="500">DeFi Protocols</text>

  <text x="740" y="435" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" font-size="12" fill="#2A2520">&#x25CF;</text>
  <text x="760" y="435" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" font-size="17" fill="#E8E2D6" font-weight="500">Developers</text>

  <text x="96" y="468" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" font-size="14" fill="#8C8578">Generate a URL, send it to the user, they review and sign with their hardware wallet</text>

  <!-- Bottom badges -->
  <rect x="72" y="530" width="100" height="30" rx="4" fill="#1C1A17" stroke="#2A2520" stroke-width="1"/>
  <text x="122" y="550" font-family="Menlo, 'Courier New', monospace" font-size="12" fill="#8C8578" text-anchor="middle">45 KB</text>

  <rect x="188" y="530" width="130" height="30" rx="4" fill="#1C1A17" stroke="#2A2520" stroke-width="1"/>
  <text x="253" y="550" font-family="Menlo, 'Courier New', monospace" font-size="12" fill="#8C8578" text-anchor="middle">No Backend</text>

  <rect x="334" y="530" width="140" height="30" rx="4" fill="#1C1A17" stroke="#2A2520" stroke-width="1"/>
  <text x="404" y="550" font-family="Menlo, 'Courier New', monospace" font-size="12" fill="#8C8578" text-anchor="middle">IPFS-Hosted</text>

  <rect x="490" y="530" width="140" height="30" rx="4" fill="#1C1A17" stroke="#2A2520" stroke-width="1"/>
  <text x="560" y="550" font-family="Menlo, 'Courier New', monospace" font-size="12" fill="#8C8578" text-anchor="middle">Open Source</text>

  <!-- Domain bottom-right -->
  <text x="1128" y="550" font-family="Menlo, 'Courier New', monospace" font-size="12" fill="#C8A97E" text-anchor="end" opacity="0.5">securesign.xyz</text>
</svg>"""
