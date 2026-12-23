// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";

interface ITokenReceiver {
    function onTokenTransfer(address from, uint256 amount, bytes calldata data) external returns (bool);
}

/// G$ stand-in: an ERC-20 with GoodDollar's transferAndCall and permit.
contract MockGoodDollar is ERC20("GoodDollar", "G$"), ERC20Permit("GoodDollar") {
    mapping(address => bool) public blocked;
    bool public paused;

    function setBlocked(address a, bool b) external {
        blocked[a] = b;
    }

    function setPaused(bool b) external {
        paused = b;
    }

    function _update(address from, address to, uint256 value) internal override {
        require(!paused && !blocked[from] && !blocked[to], "G$ blocked");
        super._update(from, to, value);
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function transferAndCall(address to, uint256 amount, bytes calldata data) external returns (bool) {
        _transfer(msg.sender, to, amount);
        require(ITokenReceiver(to).onTokenTransfer(msg.sender, amount, data), "Contract Fallback failed");
        return true;
    }
}

contract MockUsdt is ERC20("Tether USD", "USDT") {
    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

/// Superfluid forwarder stand-in: lets a test set anyone's flow rate.
contract MockForwarder {
    mapping(address => int96) public rate;
    mapping(address => uint256) public since;
    bool public broken;

    function setRate(address sender, int96 r) external {
        rate[sender] = r;
    }

    function openStream(address sender, int96 r) external {
        rate[sender] = r;
        since[sender] = block.timestamp;
    }

    function setBroken(bool b) external {
        broken = b;
    }

    function getFlowInfo(address, address sender, address) external view returns (uint256, int96, uint256, uint256) {
        require(!broken, "broken");
        return (since[sender], rate[sender], 0, 0);
    }
}
