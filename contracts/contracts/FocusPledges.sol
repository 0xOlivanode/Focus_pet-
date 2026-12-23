// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/metatx/ERC2771Context.sol";

interface IFocusPet {
    function goodDollar() external view returns (address);
    function ubiPool() external view returns (address);
    function focusedOn(address user, uint256 day) external view returns (uint256 secondsFocused);
    function awardPledgeXp(address user, uint256 xp) external;
}

/// Put down G$, then focus `dailySeconds` a day on `target` days. Reach the
/// target and all of it comes back, with bonus XP. Fall short and the missed
/// share goes to the GoodDollar UBI pool.
///
/// Nobody, including FocusPet, earns from a missed goal, so there is nothing to
/// win by cheating. This contract has no owner and can't be upgraded: pledged G$
/// can only go back to the player or to the UBI pool.
contract FocusPledges is ReentrancyGuard, ERC2771Context {
    using SafeERC20 for IERC20;

    struct Pledge {
        uint128 amount;
        uint32 startDay;     // UTC day number it was made on
        uint32 endDay;       // first UTC day that no longer counts
        uint32 dailySeconds;
        uint32 target;       // days needed
    }

    IERC20 public immutable goodDollar;
    IFocusPet public immutable focusPet;
    address public immutable ubiPool;

    // Limits on calls to FocusPet, so that even a broken FocusPet that burns all
    // the gas it's given can't stop a refund.
    uint256 private constant READ_GAS = 50_000;
    uint256 private constant AWARD_GAS = 200_000;

    uint256 public constant MIN_PLEDGE = 10 ether;
    uint256 public constant MAX_PLEDGE = 100_000 ether;

    mapping(address => Pledge) public pledges;
    uint256 public totalPledged;

    event PledgeStarted(address indexed player, uint256 amount, uint256 target, uint256 dailySeconds, uint256 endDay);
    event PledgeSettled(address indexed player, uint256 daysDone, uint256 refunded, uint256 missed);
    event Donated(uint256 amount);

    error InvalidAddress();
    error OnlyGoodDollar();
    error PledgeAlreadyOpen();
    error InvalidAmount();
    error InvalidDays();
    error InvalidDailyGoal();
    error NotCovered();
    error NoPledge();
    error StillRunning();
    error NotEnoughGas();

    /// `_forwarder` is the FocusForwarder contract, for gasless pledges.
    constructor(address _goodDollar, address _focusPet, address _ubiPool, address _forwarder) ERC2771Context(_forwarder) {
        // These can never be changed, so make sure this is the live FocusPet and
        // not, say, its bare implementation.
        if (IFocusPet(_focusPet).goodDollar() != _goodDollar || IFocusPet(_focusPet).ubiPool() != _ubiPool) revert InvalidAddress();
        if (_goodDollar == address(0) || _ubiPool == address(0)) revert InvalidAddress();
        goodDollar = IERC20(_goodDollar);
        focusPet = IFocusPet(_focusPet);
        ubiPool = _ubiPool;
    }

    // ── Starting ──────────────────────────────────────────────────────────────

    /// Two steps: approve this contract for `amount` G$ first.
    function start(uint256 amount, uint256 target, uint256 windowDays, uint256 dailySeconds) external nonReentrant {
        address player = _msgSender(); // whoever signed, for a gasless request
        _start(player, amount, target, windowDays, dailySeconds);
        goodDollar.safeTransferFrom(player, address(this), amount);
        _requireCovered();
    }

    /// One step: goodDollar.transferAndCall(pledges, amount, abi.encode(target, windowDays, dailySeconds)).
    /// If this reverts, the whole transaction does and the player keeps their G$.
    function onTokenTransfer(address from, uint256 amount, bytes calldata data) external nonReentrant returns (bool) {
        if (msg.sender != address(goodDollar)) revert OnlyGoodDollar();
        (uint256 target, uint256 windowDays, uint256 dailySeconds) = abi.decode(data, (uint256, uint256, uint256));
        _start(from, amount, target, windowDays, dailySeconds);
        _requireCovered();
        return true;
    }

    function _start(address player, uint256 amount, uint256 target, uint256 windowDays, uint256 dailySeconds) internal {
        if (pledges[player].amount != 0) revert PledgeAlreadyOpen();
        if (amount < MIN_PLEDGE || amount > MAX_PLEDGE) revert InvalidAmount();
        if (target < 3 || target > windowDays || windowDays > 30) revert InvalidDays();
        if (dailySeconds < 10 minutes || dailySeconds > 4 hours) revert InvalidDailyGoal();

        // Today is an extra day, so starting late in the day costs nothing.
        uint256 today = block.timestamp / 1 days;
        uint256 endDay = today + windowDays + 1;
        pledges[player] = Pledge(uint128(amount), uint32(today), uint32(endDay), uint32(dailySeconds), uint32(target));
        totalPledged += amount;
        emit PledgeStarted(player, amount, target, dailySeconds, endDay);
    }

    // ── Settling ──────────────────────────────────────────────────────────────

    /// Pays out a pledge that is kept or over. Anyone may call it: the G$ only
    /// ever goes to the player and the UBI pool.
    function settle(address player) external nonReentrant {
        Pledge memory p = pledges[player];
        if (p.amount == 0) revert NoPledge();
        uint256 done = _daysDone(player, p);
        if (done < p.target && block.timestamp / 1 days < p.endDay) revert StillRunning();

        uint256 refund = uint256(p.amount) * done / p.target;
        delete pledges[player];
        totalPledged -= p.amount;
        emit PledgeSettled(player, done, refund, p.amount - refund);

        if (refund > 0) goodDollar.safeTransfer(player, refund);
        _donate();
        if (done == p.target) {
            // Without this, a stranger could settle with too little gas and cost
            // the player their bonus.
            if (gasleft() < AWARD_GAS + AWARD_GAS / 10) revert NotEnoughGas();
            // A problem over there must never hold up the money.
            try focusPet.awardPledgeXp{gas: AWARD_GAS}(player, uint256(p.target) * p.dailySeconds / 10) {} catch {}
        }
    }

    /// Sends any G$ that doesn't belong to an open pledge to the UBI pool.
    function donate() external nonReentrant {
        _donate();
    }

    // If the pool can't receive right now, the G$ waits here for the next call
    // rather than blocking the player's refund.
    function _donate() internal {
        // Less than it owes is only possible if G$ itself takes some away. Even
        // then, payouts go on.
        uint256 held = goodDollar.balanceOf(address(this));
        if (held <= totalPledged) return;
        uint256 spare = held - totalPledged;
        try goodDollar.transfer(ubiPool, spare) returns (bool ok) {
            if (ok) emit Donated(spare);
        } catch {}
    }

    function _daysDone(address player, Pledge memory p) internal view returns (uint256 done) {
        uint256 last = block.timestamp / 1 days;
        if (last >= p.endDay) last = p.endDay - 1;
        for (uint256 day = p.startDay; day <= last && done < p.target; day++) {
            // If FocusPet can't answer, the player gets the benefit of the doubt.
            try focusPet.focusedOn{gas: READ_GAS}(player, day) returns (uint256 focused) {
                if (focused >= p.dailySeconds) done++;
            } catch {
                done++;
            }
        }
    }

    function _requireCovered() internal view {
        if (goodDollar.balanceOf(address(this)) < totalPledged) revert NotCovered();
    }

    // ── Views ─────────────────────────────────────────────────────────────────

    function progress(address player) external view returns (uint256 daysDone, uint256 target, uint256 endDay, bool canSettle) {
        Pledge memory p = pledges[player];
        if (p.amount == 0) return (0, 0, 0, false);
        daysDone = _daysDone(player, p);
        target = p.target;
        endDay = p.endDay;
        canSettle = daysDone == target || block.timestamp / 1 days >= endDay;
    }
}
