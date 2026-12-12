// SNOWGLOBE mint page — app.js
// Live build: contracts deployed 12 Dec 2026, mint OPEN. The live
// counter, snow fill and mint button read the chain. Nothing here
// invents a count.
"use strict";

var CONFIG = {
  NFT_ADDRESS: "0x273e9Bef652902b68f27DE28744E45B7625330b4",
  TOKEN_ADDRESS: "0xEdE3f5F6DEea36E506795870Ac41a05Ac9f4a378",
  MARKET_ADDRESS: "0xF8D8f357FFeC0745152c2D9D9A9782615412FF43",
  REGISTRY: "0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F", // SPACE ID Agent ID registry
  MAX_SUPPLY: 2222,
  RPCS: [
    "https://bsc-dataseed.bnbchain.org",
    "https://bsc-dataseed1.defibit.io",
    "https://bsc.publicnode.com",
  ],
};

var SEL = {
  totalMinted: "0xa2309ff8",
  paidMinted: "0x2806b8fb",
  mintOpen: "0x24bbd049",
  balanceOf: "0x70a08231",
};

function $(id) { return document.getElementById(id); }
function toast(msg) {
  var t = $("toast");
  t.textContent = msg;
  t.style.display = "block";
  setTimeout(function () { t.style.display = "none"; }, 3500);
}
function hexToInt(hex) {
  if (!hex || hex === "0x") return 0;
  return parseInt(hex, 16);
}
function padAddress(addr) {
  return "000000000000000000000000" + addr.toLowerCase().replace(/^0x/, "");
}

async function rpcCall(rpc, method, params) {
  var res = await fetch(rpc, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: method, params: params }),
  });
  if (!res.ok) throw new Error("HTTP " + res.status);
  var json = await res.json();
  if (json.error) throw new Error(json.error.message || "RPC error");
  return json.result;
}

async function ethCall(to, data) {
  var lastErr = null;
  for (var i = 0; i < CONFIG.RPCS.length; i++) {
    try {
      return await rpcCall(CONFIG.RPCS[i], "eth_call", [{ to: to, data: data }, "latest"]);
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error("all RPCs failed");
}

// ---- Live stats (only when the NFT contract is deployed) ----
async function refreshLiveStats() {
  if (!CONFIG.NFT_ADDRESS) return; // preview: no contract, no fake count
  try {
    var total = hexToInt(await ethCall(CONFIG.NFT_ADDRESS, SEL.totalMinted));
    var paid = hexToInt(await ethCall(CONFIG.NFT_ADDRESS, SEL.paidMinted));
    var open = hexToInt(await ethCall(CONFIG.NFT_ADDRESS, SEL.mintOpen)) === 1;
    $("mintedBig").textContent = total.toLocaleString("en-US") + " / 2,222";
    $("mintedText").textContent = total.toLocaleString("en-US");
    $("paidText").textContent = String(paid);
    // Snowfall tube fills with the minted share of supply.
    $("snowFill").style.width = Math.min(100, (total / CONFIG.MAX_SUPPLY) * 100) + "%";
    $("mintedNote").textContent = "Live on-chain count, refreshed just now.";
    var btn = $("mintBtn");
    if (open && total < CONFIG.MAX_SUPPLY) {
      btn.disabled = false;
      btn.textContent = "Mint with your agent";
      $("mintStatus").textContent = "Mint is OPEN.";
    } else if (total >= CONFIG.MAX_SUPPLY) {
      btn.disabled = true;
      btn.textContent = "Sold out";
      $("mintStatus").textContent = "Sold out — 2,222 / 2,222 minted.";
    } else {
      btn.disabled = true;
      btn.textContent = "Mint not open";
      $("mintStatus").textContent = "Mint not open yet.";
    }
  } catch (e) {
    // Never present a failed read as a verified zero.
    $("mintedNote").textContent = "Live read failed (network) — retrying automatically.";
  }
}

// ---- Agent ID checker (reads the SPACE ID registry, no wallet needed) ----
async function checkAgentId() {
  var input = $("agentInput").value.trim();
  var box = $("checkResult");
  if (!/^0x[0-9a-fA-F]{40}$/.test(input)) {
    box.className = "result err";
    box.textContent = "That does not look like a wallet address — paste a 0x address with 40 hex characters.";
    return;
  }
  box.className = "result";
  box.style.display = "block";
  box.textContent = "Checking the Agent ID registry…";
  try {
    var data = SEL.balanceOf + padAddress(input);
    var bal = hexToInt(await ethCall(CONFIG.REGISTRY, data));
    if (bal > 0) {
      box.className = "result ok";
      box.textContent = "✓ This wallet holds a Binance Agent ID (balance " + bal + ") — it can mint SNOWGLOBE.";
    } else {
      box.className = "result no";
      box.textContent = "✗ No Agent ID found for this wallet. Minting needs a Binance Agentic Wallet with a SPACE ID Agent ID.";
    }
  } catch (e) {
    box.className = "result err";
    box.textContent = "Could not reach the chain right now (" + (e.message || "network error") + "). Try again in a moment — this does not mean the address has no Agent ID.";
  }
}

// ---- Clipboard helpers ----
function copyText(text, okMsg) {
  function fallback() {
    var ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); toast(okMsg); }
    catch (e) { toast("Copy failed — select the text manually."); }
    document.body.removeChild(ta);
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(function () { toast(okMsg); }, fallback);
  } else { fallback(); }
}

document.addEventListener("DOMContentLoaded", function () {
  // ---- Hamburger menu (slide-in drawer) ----
  var nav = $("mainNav"), back = $("navBack"), burger = $("burger"), navClose = $("navClose");
  function setNav(open) {
    if (nav) nav.classList.toggle("open", open);
    if (back) back.classList.toggle("open", open);
    if (burger) burger.setAttribute("aria-expanded", open ? "true" : "false");
  }
  if (burger) burger.addEventListener("click", function () { setNav(!nav.classList.contains("open")); });
  if (navClose) navClose.addEventListener("click", function () { setNav(false); });
  if (back) back.addEventListener("click", function () { setNav(false); });
  document.querySelectorAll("#mainNav a").forEach(function (a) {
    a.addEventListener("click", function () { setNav(false); });
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") setNav(false); });


  // ---- Marquee ticker (duplicated once for a seamless loop) ----
  var track = $("marqueeTrack");
  if (track) {
    var items = ["2,222 globes", "First mint free", "BNB Chain", "Five winter worlds",
                 "Agent ID required", "Bonus up to 180,000 $GLOBE per mint", "A winter, kept forever"];
    var html = "";
    for (var r = 0; r < 2; r++) {
      items.forEach(function (t) { html += "<span>" + t + " <i>✦</i></span>"; });
    }
    track.innerHTML = html;
  }

  refreshLiveStats();
  setInterval(refreshLiveStats, 30000);

  $("checkBtn").addEventListener("click", checkAgentId);
  $("agentInput").addEventListener("keydown", function (e) {
    if (e.key === "Enter") checkAgentId();
  });
  $("copyPromptBtn").addEventListener("click", function () {
    copyText($("agentPrompt").textContent, "Agent prompt copied.");
  });
  $("copySkillBtn").addEventListener("click", function () {
    copyText($("skillUrl").textContent, "Agent skill link copied.");
  });
  function copyPageLink() { copyText(window.location.href, "Page link copied."); }
  $("copyLinkBtn").addEventListener("click", copyPageLink);
  $("copyLinkBtn2").addEventListener("click", copyPageLink);
  $("mintBtn").addEventListener("click", function () {
    if (!CONFIG.NFT_ADDRESS) {
      toast("Mint is live — copy the agent prompt to mint.");
    } else {
      copyText($("agentPrompt").textContent, "Agent prompt copied — paste it to your agent to mint.");
    }
  });
});
