// SPDX-License-Identifier: MIT
// SNOWGLOBE — SnowglobeNFT (BEP-721).
// ERC721 + ERC-2981 (5% royalty) + Ownable. Sequential token IDs 1..maxSupply.
// Price ladder per wallet (mint count drives the price):
//   #1 FREE (Agent ID required), #2 = 0.0005 BNB, #3 = 0.001 BNB,
//   #4 = 0.002 BNB, #5 = 0.003 BNB, #6 = 0.005 BNB; max 6 per wallet.
// Agent ID gate: the SPACE ID registry (constructor parameter — NOT
// hardcoded, so tests can pass a mock) must show balanceOf(caller) > 0.
// EOA-only gate: msg.sender == tx.origin (same pattern as the Docket desk).
// Bonus ladder by the wallet's mint step (accrued on EVERY mint, free
// included, via token.accrue): #1 = 10,000, #2 = 50,000, #3 = 90,000,
// #4 = 120,000, #5 = 150,000, #6 = 180,000 $GLOBE. A full six-mint
// wallet accrues exactly 600,000 — the token's per-wallet cap.
// Batch mint(uint256 qty) prices and accrues each step in order.
// The NFT contract must be set as the token minter post-deploy:
//   token.setMinter(nftAddress)  — see predictions.md wiring order.
//   *** NEVER call token.setMinter again afterwards *** — it REPLACES the
//   minter and breaks bonus accrual (see TEMPLATE.md, lesson a).
// NOTE (per-project alternative): this template mints SEQUENTIALLY
// (token IDs 1, 2, 3, ...). The deck-draw (swap-and-pop) random draw used
// by several past projects is the alternative — swap the _mint block for a
// deck draw if the project needs random IDs; the ladder, gates and bonus
// logic stay identical.
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/token/common/ERC2981.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/Strings.sol";

interface ITokenAccrue {
    function accrue(address to, uint256 amount) external;
}

interface IAgentRegistry {
    function balanceOf(address account) external view returns (uint256);
}

contract SnowglobeNFT is ERC721, ERC2981, Ownable {
    using Strings for uint256;

    ITokenAccrue public immutable TOKEN;
    IAgentRegistry public immutable REGISTRY;

    uint256 public immutable MAX_SUPPLY;
    uint256 public constant MAX_PER_WALLET = 6;

    uint256 public constant PRICE_2 = 0.0005 ether;
    uint256 public constant PRICE_3 = 0.001 ether;
    uint256 public constant PRICE_4 = 0.002 ether;
    uint256 public constant PRICE_5 = 0.003 ether;
    uint256 public constant PRICE_6 = 0.005 ether;

    uint256 public constant BONUS_1 = 10_000 ether;
    uint256 public constant BONUS_2 = 50_000 ether;
    uint256 public constant BONUS_3 = 90_000 ether;
    uint256 public constant BONUS_4 = 120_000 ether;
    uint256 public constant BONUS_5 = 150_000 ether;
    uint256 public constant BONUS_6 = 180_000 ether;

    address public royaltyReceiver;
    string private _baseTokenURI;
    bool public mintOpen;

    uint256 public nextId = 1;
    uint256 public totalMinted;
    uint256 public paidMinted;
    uint256 public freeMinted;
    mapping(address => uint256) public mintedOf;

    error NotEOA();
    error NotAgent();
    error MintClosed();
    error OverLimit();
    error SoldOut();
    error WrongValue(uint256 expected);
    error InvalidStep();
    error InvalidQuantity();

    event Minted(uint256 indexed tokenId, address indexed minter, uint256 price, bool freeMint);
    event MintOpenSet(bool open);
    event BaseURISet(string baseURI);
    event RoyaltyReceiverSet(address indexed royaltyReceiver);

    constructor(
        string memory name_,
        string memory symbol_,
        uint256 maxSupply_,
        string memory baseURI_,
        address tokenAddress,
        address royaltyReceiver_,
        address registry_,
        address owner_
    ) ERC721(name_, symbol_) Ownable(owner_) {
        MAX_SUPPLY = maxSupply_;
        _baseTokenURI = baseURI_;
        TOKEN = ITokenAccrue(tokenAddress);
        royaltyReceiver = royaltyReceiver_;
        REGISTRY = IAgentRegistry(registry_);
        _setDefaultRoyalty(royaltyReceiver_, 500); // 5%
    }

    /// @notice Price of a wallet's mint step (1..6). Step 1 is FREE.
    function _priceAtStep(uint256 step) internal pure returns (uint256) {
        if (step == 1) return 0;
        if (step == 2) return PRICE_2;
        if (step == 3) return PRICE_3;
        if (step == 4) return PRICE_4;
        if (step == 5) return PRICE_5;
        if (step == 6) return PRICE_6;
        revert InvalidStep();
    }

    /// @notice $GLOBE bonus accrued for a wallet's mint step (1..6).
    /// Every mint accrues, including the FREE first mint. The six steps
    /// sum to exactly 600,000 — the token's per-wallet accrued cap.
    function bonusForStep(uint256 step) public pure returns (uint256) {
        if (step == 1) return BONUS_1;
        if (step == 2) return BONUS_2;
        if (step == 3) return BONUS_3;
        if (step == 4) return BONUS_4;
        if (step == 5) return BONUS_5;
        if (step == 6) return BONUS_6;
        revert InvalidStep();
    }

    function priceFor(address wallet) public view returns (uint256) {
        uint256 minted = mintedOf[wallet];
        if (minted >= MAX_PER_WALLET) revert OverLimit();
        return _priceAtStep(minted + 1);
    }

    /// @notice Total price for minting `qty` more globes from this wallet,
    /// summing each ladder step in order.
    function priceFor(address wallet, uint256 qty) public view returns (uint256 total) {
        if (qty == 0) revert InvalidQuantity();
        if (qty > MAX_PER_WALLET) revert OverLimit();
        uint256 minted = mintedOf[wallet];
        if (minted + qty > MAX_PER_WALLET) revert OverLimit();
        for (uint256 i = 1; i <= qty; i++) {
            total += _priceAtStep(minted + i);
        }
    }

    function mint() external payable returns (uint256) {
        return _mintBatch(1);
    }

    /// @notice Batch mint: mints `qty` globes in one transaction, pricing
    /// and accruing the bonus for each ladder step in order. Returns the
    /// first token ID minted.
    function mint(uint256 qty) external payable returns (uint256) {
        return _mintBatch(qty);
    }

    function _mintBatch(uint256 qty) internal returns (uint256 firstTokenId) {
        if (!mintOpen) revert MintClosed();
        if (msg.sender != tx.origin) revert NotEOA();
        if (REGISTRY.balanceOf(msg.sender) == 0) revert NotAgent();
        if (qty == 0) revert InvalidQuantity();
        if (qty > MAX_PER_WALLET) revert OverLimit();
        if (totalMinted + qty > MAX_SUPPLY) revert SoldOut();
        uint256 totalPrice = priceFor(msg.sender, qty);
        if (msg.value != totalPrice) revert WrongValue(totalPrice);

        firstTokenId = nextId;
        for (uint256 i = 0; i < qty; i++) {
            uint256 step = mintedOf[msg.sender] + 1;
            uint256 price = _priceAtStep(step);
            uint256 tokenId = nextId++;
            totalMinted++;
            mintedOf[msg.sender]++;

            bool isFree = price == 0;
            if (isFree) {
                freeMinted++;
            } else {
                paidMinted++;
            }

            _safeMint(msg.sender, tokenId);

            // Bonus accrual: every step accrues its ladder bonus, free
            // mint included. The NFT must be the token minter or this
            // call reverts and the whole mint reverts.
            TOKEN.accrue(msg.sender, bonusForStep(step));

            emit Minted(tokenId, msg.sender, price, isFree);
        }

        if (totalPrice > 0) {
            (bool ok, ) = owner().call{value: totalPrice}("");
            require(ok, "revenue forward failed");
        }
    }

    function setMintOpen(bool open_) external onlyOwner {
        mintOpen = open_;
        emit MintOpenSet(open_);
    }

    function setBaseURI(string calldata baseURI_) external onlyOwner {
        _baseTokenURI = baseURI_;
        emit BaseURISet(baseURI_);
    }

    /// @notice Royalty receiver is changeable by the owner in this
    /// template (unlike a fixed-at-deploy receiver). Changing it affects
    /// FUTURE royalty payouts only; past sales are unaffected.
    function setRoyaltyReceiver(address royaltyReceiver_) external onlyOwner {
        royaltyReceiver = royaltyReceiver_;
        _setDefaultRoyalty(royaltyReceiver_, 500);
        emit RoyaltyReceiverSet(royaltyReceiver_);
    }

    function _baseURI() internal view override returns (string memory) {
        return _baseTokenURI;
    }

    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        _requireOwned(tokenId);
        string memory base = _baseURI();
        if (bytes(base).length == 0) return "";
        return string.concat(base, tokenId.toString());
    }

    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC721, ERC2981)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
}
