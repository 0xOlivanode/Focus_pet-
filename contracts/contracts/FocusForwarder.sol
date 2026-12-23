// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/interfaces/IERC1271.sol";
import "@openzeppelin/contracts/metatx/ERC2771Forwarder.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/IERC20Permit.sol";
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";

/// Lets players act in FocusPet while someone else (normally the app's server)
/// pays the gas. FocusPet trusts this contract to say who the player is, so
/// every path below proves it: the player sent the transaction, their wallet
/// signed it, or a device key they approved signed it.
///
/// Device keys: the app creates a key on the player's device and the player
/// approves it once. The key can then save sessions, names and outfits without
/// a wallet popup. It can never move tokens by itself, delete or move the pet,
/// or approve other keys, and it stops working on its end date.
///
/// Every signature works once, for exactly what was signed, until its deadline.
/// No owner, no upgrades, and it never holds tokens.
contract FocusForwarder is ERC2771Forwarder {
    /// The player's wallet approves a device key.
    struct KeyApproval {
        address player;
        address key;
        uint48 validUntil;
        uint48 deadline;
        bytes signature;
    }

    /// A device key asks for one FocusPet call.
    struct KeyAction {
        address player;
        address key;
        uint48 deadline;
        bytes data;
        bytes signature;
    }

    /// A G$ approval signed by the player's wallet (EIP-2612).
    struct Permit {
        uint256 amount;
        uint256 deadline;
        uint8 v;
        bytes32 r;
        bytes32 s;
    }

    bytes32 private constant KEY_APPROVAL_TYPEHASH =
        keccak256("KeyApproval(address player,address key,uint48 validUntil,uint256 nonce,uint48 deadline)");
    bytes32 private constant KEY_ACTION_TYPEHASH =
        keccak256("KeyAction(address player,bytes data,uint256 nonce,uint48 deadline)");

    // What a device key may do. Nothing here moves tokens or deletes progress. A
    // stolen key can still rename the player, until they call revokeKeys.
    bytes4 private constant FOCUS = bytes4(keccak256("focusSession(uint256)"));
    bytes4 private constant HATCH = bytes4(keccak256("hatch(string,string,address)"));
    bytes4 private constant SET_NAMES = bytes4(keccak256("setNames(string,string)"));
    bytes4 private constant TOGGLE = bytes4(keccak256("toggleCosmetic(string)"));
    bytes4 private constant CLAIM = bytes4(keccak256("claimCosmetic(string)"));
    bytes4 private constant SET_REFERRER = bytes4(keccak256("setReferrer(address)"));
    // Only together with a fresh G$ approval from the wallet: see buyWithPermit.
    bytes4 private constant BUY = bytes4(keccak256("buyWithG(string,address,uint256)"));

    uint256 public constant MAX_KEY_LIFE = 90 days;

    IERC20Permit public immutable goodDollar;
    address public immutable focusPet;

    // player => round => key => valid until. Revoking starts a new round.
    mapping(address => mapping(uint256 => mapping(address => uint48))) private _keys;
    mapping(address => uint256) private _round;

    event KeyApproved(address indexed player, address indexed key, uint48 validUntil);
    event KeysRevoked(address indexed player);

    error InvalidAddress();
    error InvalidKey();
    error InvalidExpiry();
    error InvalidSignature();
    error Expired();
    error KeyNotActive();
    error ActionNotAllowed();
    error BatchesAreOff();

    constructor(address _goodDollar, address _focusPet) ERC2771Forwarder("FocusPet") {
        if (_goodDollar.code.length == 0 || _focusPet.code.length == 0) revert InvalidAddress();
        goodDollar = IERC20Permit(_goodDollar);
        focusPet = _focusPet;
    }

    // ── Device keys ───────────────────────────────────────────────────────────

    /// When `key` stops working for `player`; 0 if it isn't approved.
    function keyValidUntil(address player, address key) public view returns (uint48) {
        return _keys[player][_round[player]][key];
    }

    /// For wallets that can't sign messages: approve a key with a transaction,
    /// and optionally do a first action (e.g. hatch) in the same one.
    function approveKey(address key, uint48 validUntil, bytes calldata data) external {
        _approveKey(msg.sender, key, validUntil);
        if (data.length > 0) _call(msg.sender, data);
    }

    /// Approve a key with the wallet's signature, then run the key's first action.
    function approveKeyAndAct(KeyApproval calldata approval, KeyAction calldata action) external {
        // Someone may have sent the approval alone first; the action still counts.
        if (keyValidUntil(approval.player, approval.key) != approval.validUntil) approveKeyWithSignature(approval);
        act(action);
    }

    function approveKeyWithSignature(KeyApproval calldata a) public {
        if (block.timestamp > a.deadline) revert Expired();
        bytes32 hash = _hashTypedDataV4(
            keccak256(
                abi.encode(KEY_APPROVAL_TYPEHASH, a.player, a.key, a.validUntil, _useNonce(a.player), a.deadline)
            )
        );
        if (!_signedBy(a.player, hash, a.signature)) revert InvalidSignature();
        _approveKey(a.player, a.key, a.validUntil);
    }

    /// Turns off every key the player has approved, e.g. after losing a phone.
    /// A device key can ask for this too (see act), so it needs no gas.
    function revokeKeys() external {
        _revokeKeys(msg.sender);
    }

    function _revokeKeys(address player) private {
        _round[player]++;
        _useNonce(player); // so an approval signed before this can't be used after it
        emit KeysRevoked(player);
    }

    function _approveKey(address player, address key, uint48 validUntil) private {
        if (key == address(0) || key == player) revert InvalidKey();
        if (validUntil <= block.timestamp || validUntil > block.timestamp + MAX_KEY_LIFE) revert InvalidExpiry();
        _keys[player][_round[player]][key] = validUntil;
        emit KeyApproved(player, key, validUntil);
    }

    // ── Actions signed by a device key ────────────────────────────────────────

    /// If the action fails, everything reverts and the signature stays unused.
    function act(KeyAction calldata action) public {
        bytes4 selector = _selector(action.data);
        if (selector == this.revokeKeys.selector) {
            _checkKey(action);
            _revokeKeys(action.player);
            return;
        }
        if (
            selector != FOCUS && selector != HATCH && selector != SET_NAMES && selector != TOGGLE
                && selector != CLAIM && selector != SET_REFERRER
        ) revert ActionNotAllowed();
        _checkKey(action);
        _call(action.player, action.data);
    }

    /// Buys an item with one wallet signature: the G$ approval. The approval must
    /// be new and for exactly the agreed price, and the item goes to the player.
    /// So a stolen device key can't spend anything the wallet hasn't just approved.
    function buyWithPermit(KeyAction calldata action, Permit calldata permit) external {
        if (_selector(action.data) != BUY) revert ActionNotAllowed();
        (, address recipient, uint256 maxPrice) = abi.decode(action.data[4:], (string, address, uint256));
        if (recipient != action.player || maxPrice != permit.amount) revert ActionNotAllowed();
        _checkKey(action);
        goodDollar.permit(action.player, focusPet, permit.amount, permit.deadline, permit.v, permit.r, permit.s);
        _call(action.player, action.data);
    }

    function _checkKey(KeyAction calldata a) private {
        if (block.timestamp > a.deadline) revert Expired();
        if (block.timestamp > keyValidUntil(a.player, a.key)) revert KeyNotActive();
        bytes32 hash = _hashTypedDataV4(
            keccak256(abi.encode(KEY_ACTION_TYPEHASH, a.player, keccak256(a.data), _useNonce(a.key), a.deadline))
        );
        (address signer, ECDSA.RecoverError err,) = ECDSA.tryRecover(hash, a.signature);
        if (err != ECDSA.RecoverError.NoError || signer != a.key) revert InvalidSignature();
    }

    // ── Actions signed by the wallet itself ───────────────────────────────────
    // For everything a device key may not do: `execute` from OpenZeppelin's
    // forwarder, for any FocusPet or FocusPledges player function.

    /// Like execute, after approving G$ with the player's second signature. The
    /// approval goes from the signer of the request to the contract it is for.
    function permitAndExecute(ForwardRequestData calldata request, Permit calldata permit) external payable {
        // Anyone can use up a permit first, which leaves the approval in place.
        // So carry on: without an approval the purchase itself fails.
        try goodDollar.permit(
            request.from, request.to, permit.amount, permit.deadline, permit.v, permit.r, permit.s
        ) {} catch {}
        execute(request);
    }

    /// Off: a batch carries on when a request in it fails, so anyone who saw a
    /// signed request could use it up by sending it in a way that makes it fail.
    function executeBatch(ForwardRequestData[] calldata, address payable) public payable override {
        revert BatchesAreOff();
    }

    // ── Internals ─────────────────────────────────────────────────────────────

    function _selector(bytes calldata data) private pure returns (bytes4) {
        if (data.length < 4) revert ActionNotAllowed();
        return bytes4(data[:4]);
    }

    /// Calls FocusPet as `player` (ERC-2771) and passes on its error, if any.
    function _call(address player, bytes calldata data) private {
        // While FocusPet doesn't trust this contract it would ignore `player` and
        // act for this contract instead.
        if (!_isTrustedByTarget(focusPet)) revert ERC2771UntrustfulTarget(focusPet, address(this));
        (bool ok, bytes memory result) = focusPet.call(abi.encodePacked(data, player));
        if (!ok) {
            assembly ("memory-safe") {
                revert(add(result, 32), mload(result))
            }
        }
    }

    /// A normal signature is tried first even for an address with code, because
    /// upgraded wallets (EIP-7702) can still sign normally.
    function _signedBy(address signer, bytes32 hash, bytes calldata signature) private view returns (bool) {
        (address recovered, ECDSA.RecoverError err,) = ECDSA.tryRecover(hash, signature);
        if (err == ECDSA.RecoverError.NoError && recovered == signer) return true;
        if (signer.code.length == 0) return false;
        (bool ok, bytes memory result) = signer.staticcall(abi.encodeCall(IERC1271.isValidSignature, (hash, signature)));
        return ok && result.length >= 32 && abi.decode(result, (bytes32)) == bytes32(IERC1271.isValidSignature.selector);
    }
}
