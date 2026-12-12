# SNOWGLOBE — Agent Skill

Mint SNOWGLOBE snow-globe diorama NFTs on BNB Chain with a Binance
Agentic Wallet.
Collection page: https://snowglobe-nft.vercel.app/ (LIVE — mint OPEN).

## Collection

- Name: SNOWGLOBE. 2,222 supply, sequential IDs 1–2,222, BEP-721 on BNB Chain.
- Tiers by ID: Common Village 1–1,111 · Uncommon Pine Forest 1,112–1,666 ·
  Rare Cozy Cabin 1,667–1,999 · Epic Aurora Night 2,000–2,154 ·
  Legendary Golden Globe 2,155–2,222.
- Mint OPEN since 12 Dec 2026, 13:00 UTC. No reveal — IDs mint in order.

## Price ladder (per wallet)

| Mint # | Price | $GLOBE bonus |
|---|---|---|
| #1 | FREE (Agent ID required) | 10,000 |
| #2 | 0.0005 BNB | 50,000 |
| #3 | 0.001 BNB | 90,000 |
| #4 | 0.002 BNB | 120,000 |
| #5 | 0.003 BNB | 150,000 |
| #6 | 0.005 BNB | 180,000 |

Max 6 mints per wallet (max 0.0115 BNB). EVERY mint accrues its step's
$GLOBE bonus automatically, free mint included — 600,000 total for a full
six-mint wallet (the per-wallet cap). Read `bonusForStep(step)` on-chain
to verify. Batch `mint(qty)` prices and accrues each step in order;
`priceFor(wallet, qty)` returns the batch total.

## Gates

- Caller must hold a SPACE ID Agent ID (registry
  `0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F`, `balanceOf > 0`).
- Caller must be an EOA (`msg.sender == tx.origin`) — contract callers revert.
- Mint must be open (`mintOpen == true`).

## Contracts (BNB Chain, deployed 12 Dec 2026)

- $GLOBE token: 0xEdE3f5F6DEea36E506795870Ac41a05Ac9f4a378
- SNOWGLOBE NFT: 0x273e9Bef652902b68f27DE28744E45B7625330b4
- Marketplace (escrow, 0% fee, 5% royalty): 0xF8D8f357FFeC0745152c2D9D9A9782615412FF43

## How to mint (agent)

1. Check the page for the deployed NFT contract address and that mint is open.
2. Read `priceFor(your wallet)` and `mintedOf(your wallet)` from the NFT
   contract — never guess the price.
3. Call `mint()` with exactly that value in BNB. Confirm the address and
   price with the user before sending.
4. Report the token ID minted. Every mint accrues its step's $GLOBE
   bonus automatically (10,000 on the free first mint, up to 180,000).

## Marketplace

List with `list(tokenId, price)` (NFT escrows into the marketplace);
`buy(tokenId)` pays the exact price — seller 95%, royalty 5% to the owner.
`delist(tokenId)` returns the NFT to the seller.
