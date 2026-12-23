// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {Test} from "forge-std/Test.sol";
import {ERC2771Forwarder} from "@openzeppelin/contracts/metatx/ERC2771Forwarder.sol";
import {FocusForwarder} from "../../contracts/FocusForwarder.sol";

interface IPermitToken {
    function DOMAIN_SEPARATOR() external view returns (bytes32);
    function nonces(address owner) external view returns (uint256);
}

/// Builds the signatures a player's wallet would.
abstract contract Signing is Test {
    bytes32 constant REQUEST = keccak256(
        "ForwardRequest(address from,address to,uint256 value,uint256 gas,uint256 nonce,uint48 deadline,bytes data)"
    );
    bytes32 constant PERMIT =
        keccak256("Permit(address owner,address spender,uint256 value,uint256 nonce,uint256 deadline)");

    bytes32 constant KEY_APPROVAL =
        keccak256("KeyApproval(address player,address key,uint48 validUntil,uint256 nonce,uint48 deadline)");
    bytes32 constant KEY_ACTION = keccak256("KeyAction(address player,bytes data,uint256 nonce,uint48 deadline)");

    function signKeyApproval(FocusForwarder f, uint256 walletKey, address player, address key, uint48 validUntil)
        internal view returns (FocusForwarder.KeyApproval memory a)
    {
        a.player = player;
        a.key = key;
        a.validUntil = validUntil;
        a.deadline = uint48(block.timestamp + 5 minutes);
        a.signature = _sign(f, walletKey, keccak256(abi.encode(KEY_APPROVAL, player, key, validUntil, f.nonces(player), a.deadline)));
    }

    function signKeyAction(FocusForwarder f, uint256 deviceKey, address player, uint256 nonce, bytes memory data)
        internal view returns (FocusForwarder.KeyAction memory a)
    {
        a.player = player;
        a.key = vm.addr(deviceKey);
        a.deadline = uint48(block.timestamp + 5 minutes);
        a.data = data;
        a.signature = _sign(f, deviceKey, keccak256(abi.encode(KEY_ACTION, player, keccak256(data), nonce, a.deadline)));
    }

    function _sign(FocusForwarder f, uint256 key, bytes32 structHash) private view returns (bytes memory) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, keccak256(abi.encodePacked("\x19\x01", domain(f), structHash)));
        return abi.encodePacked(r, s, v);
    }

    function domain(FocusForwarder f) internal view returns (bytes32) {
        return keccak256(abi.encode(
            keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
            keccak256("FocusPet"), keccak256("1"), block.chainid, address(f)
        ));
    }

    function signRequest(FocusForwarder f, uint256 key, address from, address to, bytes memory data, uint256 gas_)
        internal view returns (ERC2771Forwarder.ForwardRequestData memory r)
    {
        r.from = from;
        r.to = to;
        r.gas = gas_;
        r.deadline = uint48(block.timestamp + 5 minutes);
        r.data = data;
        bytes32 h = keccak256(abi.encode(REQUEST, from, to, uint256(0), gas_, f.nonces(from), r.deadline, keccak256(data)));
        r.signature = _sign(f, key, h);
    }

    function signPermit(address token, uint256 key, address spender, uint256 amount, uint256 deadline)
        internal view returns (FocusForwarder.Permit memory p)
    {
        address signer = vm.addr(key);
        bytes32 h = keccak256(abi.encode(PERMIT, signer, spender, amount, IPermitToken(token).nonces(signer), deadline));
        p.amount = amount;
        p.deadline = deadline;
        (p.v, p.r, p.s) = vm.sign(key, keccak256(abi.encodePacked("\x19\x01", IPermitToken(token).DOMAIN_SEPARATOR(), h)));
    }
}
