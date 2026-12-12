// SPDX-License-Identifier: MIT
// Test-only mocks for SNOWGLOBE.
// The real SPACE ID Agent ID registry lives at
// 0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F on BSC mainnet; on the local
// Hardhat network that address holds no code, so tests deploy this mock
// and pass its address as the registry constructor parameter of
// SnowglobeNFT (the registry is NEVER hardcoded in the contracts).
pragma solidity ^0.8.24;

contract MockAgentRegistry {
    mapping(address => uint256) public balances;

    function setBalance(address account, uint256 amount) external {
        balances[account] = amount;
    }

    function setBalances(address[] calldata accounts, uint256 amount) external {
        for (uint256 i = 0; i < accounts.length; i++) {
            balances[accounts[i]] = amount;
        }
    }

    function balanceOf(address account) external view returns (uint256) {
        return balances[account];
    }
}

// Test-only helper: a contract that forwards mint() calls to SnowglobeNFT,
// used to prove the EOA gate (msg.sender == tx.origin) rejects contract
// callers with NotEOA.
interface INftLike {
    function mint() external payable returns (uint256);
}

contract NftCaller {
    function mint(address nft) external payable returns (uint256) {
        return INftLike(nft).mint{value: msg.value}();
    }

    function onERC721Received(address, address, uint256, bytes calldata) external pure returns (bytes4) {
        return this.onERC721Received.selector;
    }
}
