// SNOWGLOBE — deploy prediction (Token + NFT + Marketplace only).
// Interim-owner flow (like VANDA/HACHIFUND):
//   Token owner = DEPLOYER (paired wallet) -> setMinter(NFT) -> transfer 1B -> transferOwnership(TREASURY)
//   NFT owner   = DEPLOYER (interim)      -> setMintOpen(true) -> transferOwnership(TREASURY)
//   NFT royaltyReceiver = TREASURY (revenue forwards to owner(); royalty to TREASURY)
//   Marketplace royaltyReceiver + owner = TREASURY directly.
// Run: npx hardhat run scripts/predict_deploy.js
const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");

const DEPLOYER = "0x05f63E20097c9360D9D68277b90b4a8A8cF8D7C1"; // paired wallet, interim owner
const TREASURY = "0x7379CA652f68fd1daAc11b7b87bb6B222fD129fa"; // new wallet: royalty + revenue + final owner
const PROXY = "0x4e59b44847b379578588920cA78FbF26c0B4956C";
const REGISTRY = "0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F";
const PROXY_CREATION =
  "0x604580600e600039806000f350fe7fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffe03601600081602082378035828234f58015156039578182fd5b8082525050506014600cf3";

const POOL_AMOUNT = ethers.parseEther("540000000");
const TREASURY_AMOUNT = ethers.parseEther("460000000");
const MAX_PER_WALLET = ethers.parseEther("600000");
const MAX_SUPPLY = 2222;
const BASE_URI = "https://snowglobe-nft.vercel.app/metadata/";

function predict(artifact, argTypes, argValues) {
  const args = ethers.AbiCoder.defaultAbiCoder().encode(argTypes, argValues);
  const creation = artifact.bytecode + args.slice(2);
  const predicted = ethers.getCreate2Address(PROXY, ethers.ZeroHash, ethers.keccak256(creation));
  return { creation, predicted };
}

async function main() {
  const [signer] = await ethers.getSigners();
  const gasPriceWei = 50_000_000n; // 0.05 gwei
  const outDir = path.join(__dirname, "..");
  const results = {};

  async function step(key, artifactName, argTypes, argValues, fileBase) {
    const artifact = await hre.artifacts.readArtifact(artifactName);
    const r = predict(artifact, argTypes, argValues);
    const input = ethers.concat([ethers.ZeroHash, r.creation]);
    const proxyDeployTx = await signer.sendTransaction({ data: PROXY_CREATION });
    const proxyReceipt = await proxyDeployTx.wait();
    const gasViaProxy = await ethers.provider.estimateGas({
      to: proxyReceipt.contractAddress,
      data: input,
    });
    fs.writeFileSync(path.join(outDir, `deploy_${fileBase}_inputdata.txt`), ethers.hexlify(input));
    results[key] = { predicted: r.predicted, gas: gasViaProxy.toString() };
    console.log(
      `${artifactName.padEnd(18)} predicted: ${r.predicted} | gas: ${gasViaProxy} | cost: ${Number(gasViaProxy * gasPriceWei) / 1e18} BNB`
    );
  }

  await step("token", "SnowglobeToken",
    ["string", "string", "uint256", "uint256", "uint256", "address"],
    ["SNOWGLOBE", "GLOBE", POOL_AMOUNT, TREASURY_AMOUNT, MAX_PER_WALLET, DEPLOYER], "token");

  await step("nft", "SnowglobeNFT",
    ["string", "string", "uint256", "string", "address", "address", "address", "address"],
    ["SNOWGLOBE", "GLOBE", MAX_SUPPLY, BASE_URI, results.token.predicted, TREASURY, REGISTRY, DEPLOYER],
    "nft");

  await step("market", "SnowglobeMarketplace",
    ["address", "address", "address"],
    [results.nft.predicted, TREASURY, TREASURY], "market");

  const totalGas = Number(results.token.gas) + Number(results.nft.gas) + Number(results.market.gas);
  console.log("DEPLOYER (interim owner):", DEPLOYER);
  console.log("TREASURY (royalty/final owner):", TREASURY);
  console.log("Total deploy gas:", totalGas, "| est. cost @0.05 gwei:", (totalGas * 0.05) / 1e9, "BNB");
  fs.writeFileSync(
    path.join(outDir, "deploy_predictions.json"),
    JSON.stringify({ deployer: DEPLOYER, treasury: TREASURY, ...results }, null, 2)
  );
  console.log("Wrote deploy_token/nft/market_inputdata.txt + deploy_predictions.json");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
