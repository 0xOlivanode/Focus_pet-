// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {Base} from "./helpers/Base.sol";
import {MockGoodDollar} from "./helpers/Mocks.sol";
import {FocusPet} from "../contracts/FocusPet.sol";
import {FocusPledges} from "../contracts/FocusPledges.sol";

contract PledgesTest is Base {
    FocusPledges pl;

    function setUp() public override {
        super.setUp();
        pl = new FocusPledges(address(gd), address(pet), ubi, address(0));
        vm.prank(owner);
        pet.setPledges(address(pl));
        focus(alice, 1);
        skip(1 hours);
        vm.prank(alice);
        gd.approve(address(pl), type(uint256).max);
    }

    function start(address who, uint256 amount, uint256 target, uint256 window) internal {
        vm.prank(who);
        pl.start(amount, target, window, 20 minutes);
    }

    function days_(address who, uint256 n) internal {
        for (uint256 i; i < n; i++) {
            focus(who, 10 minutes);
            skip(20 minutes);
            focus(who, 10 minutes);
            skip(1 days - 20 minutes);
        }
    }

    function test_kept_everythingComesBackWithBonusXp() public {
        start(alice, 1_000 ether, 3, 5);
        assertEq(gd.balanceOf(alice), 9_000 ether);
        days_(alice, 3);
        uint256 xp = p(alice).xp;
        pl.settle(alice); // anyone may call it
        assertEq(gd.balanceOf(alice), 10_000 ether);
        assertEq(p(alice).xp - xp, 360); // 10% of 3 x 20 minutes
        assertEq(pl.totalPledged(), 0);
    }

    function test_missed_onlyTheMissedShareGoesToUbi() public {
        start(alice, 1_000 ether, 4, 5);
        days_(alice, 1);
        vm.expectRevert(FocusPledges.StillRunning.selector);
        pl.settle(alice);
        skip(5 days);
        pl.settle(alice);
        assertEq(gd.balanceOf(alice), 9_250 ether);
        assertEq(gd.balanceOf(ubi), 750 ether);
        assertEq(gd.balanceOf(treasury), 0);
    }

    function test_focusAfterTheEndDoesNotCount() public {
        start(alice, 1_000 ether, 3, 3);
        skip(4 days);
        days_(alice, 3);
        pl.settle(alice);
        assertEq(gd.balanceOf(alice), 9_000 ether);
    }

    function test_oneStepStart() public {
        gd.mint(bob, 50 ether);
        vm.prank(bob);
        gd.transferAndCall(address(pl), 50 ether, abi.encode(uint256(3), uint256(7), uint256(600)));
        assertEq(pl.totalPledged(), 50 ether);
        MockGoodDollar fake = new MockGoodDollar();
        fake.mint(alice, 50 ether);
        vm.prank(alice);
        vm.expectRevert(FocusPledges.OnlyGoodDollar.selector);
        fake.transferAndCall(address(pl), 50 ether, abi.encode(uint256(3), uint256(7), uint256(600)));
    }

    function test_badPledgesAreRefused() public {
        vm.startPrank(alice);
        vm.expectRevert(FocusPledges.InvalidAmount.selector);
        pl.start(9 ether, 3, 5, 600);
        vm.expectRevert(FocusPledges.InvalidAmount.selector);
        pl.start(100_001 ether, 3, 5, 600);
        vm.expectRevert(FocusPledges.InvalidDays.selector);
        pl.start(10 ether, 0, 5, 600);
        vm.expectRevert(FocusPledges.InvalidDays.selector);
        pl.start(10 ether, 6, 5, 600);
        vm.expectRevert(FocusPledges.InvalidDays.selector);
        pl.start(10 ether, 6, 31, 600);
        vm.expectRevert(FocusPledges.InvalidDailyGoal.selector);
        pl.start(10 ether, 3, 5, 0);
        pl.start(10 ether, 3, 5, 600);
        vm.expectRevert(FocusPledges.PledgeAlreadyOpen.selector);
        pl.start(10 ether, 3, 5, 600);
        vm.stopPrank();
        vm.expectRevert(FocusPledges.NoPledge.selector);
        pl.settle(bob);
    }

    function test_petCannotMoveAwayFromAnOpenPledge() public {
        start(alice, 10 ether, 3, 3);
        vm.prank(alice);
        vm.expectRevert(FocusPet.SettlePledgeFirst.selector);
        pet.migratePet(bob);
        skip(5 days);
        pl.settle(alice);
        vm.prank(alice);
        pet.migratePet(bob);
    }

    // ── Things going wrong elsewhere never trap a player's money ─────────────

    function test_blockedUbiPool_stillRefundsThePlayer() public {
        start(alice, 1_000 ether, 4, 5);
        days_(alice, 2);
        skip(5 days);
        gd.setBlocked(ubi, true);
        pl.settle(alice);
        assertEq(gd.balanceOf(alice), 9_500 ether);
        gd.setBlocked(ubi, false);
        pl.donate();
        assertEq(gd.balanceOf(ubi), 500 ether);
    }

    function test_pausedG_refundsOnceItIsBack() public {
        start(alice, 1_000 ether, 3, 5);
        days_(alice, 3);
        gd.setPaused(true);
        vm.expectRevert();
        pl.settle(alice);
        gd.setPaused(false);
        skip(100 days);
        pl.settle(alice);
        assertEq(gd.balanceOf(alice), 10_000 ether);
    }

    function test_brokenFocusPet_refundsInFull() public {
        start(alice, 1_000 ether, 3, 5);
        vm.etch(address(pet), hex"fe"); // every call fails
        skip(6 days);
        pl.settle(alice);
        assertEq(gd.balanceOf(alice), 10_000 ether);
    }

    function test_strangerCannotCostThePlayerTheirBonus() public {
        start(alice, 1_000 ether, 3, 5);
        days_(alice, 3);
        uint256 xp = p(alice).xp;
        for (uint256 g = 60_000; g < 600_000; g += 5_000) {
            uint256 snap = vm.snapshotState();
            vm.prank(bob);
            try pl.settle{gas: g}(alice) {
                assertEq(p(alice).xp, xp + 360, "settled without the bonus");
                assertEq(gd.balanceOf(alice), 10_000 ether);
            } catch {}
            vm.revertToState(snap);
        }
    }

    function test_lowGasCannotMakeMissedDaysCount() public {
        start(alice, 1_000 ether, 3, 5);
        skip(6 days);
        for (uint256 g = 60_000; g < 600_000; g += 5_000) {
            uint256 snap = vm.snapshotState();
            vm.prank(alice);
            try pl.settle{gas: g}(alice) {
                assertEq(gd.balanceOf(alice), 9_000 ether);
            } catch {}
            vm.revertToState(snap);
        }
    }

    function test_ifGItselfTakesSomeAway_payoutsGoOn() public {
        start(alice, 1_000 ether, 3, 5);
        gd.mint(bob, 1_000 ether);
        vm.startPrank(bob);
        gd.approve(address(pl), 1_000 ether);
        pl.start(1_000 ether, 3, 5, 10 minutes);
        vm.stopPrank();
        deal(address(gd), address(pl), 1_999 ether);
        days_(alice, 3);
        pl.settle(alice);
        assertEq(gd.balanceOf(alice), 10_000 ether);
    }

    function test_cannotBeDeployedAgainstTheWrongContract() public {
        FocusPet bare = new FocusPet();
        vm.expectRevert(FocusPledges.InvalidAddress.selector);
        new FocusPledges(address(gd), address(bare), ubi, address(0));
        vm.expectRevert(FocusPledges.InvalidAddress.selector);
        new FocusPledges(address(gd), address(pet), bob, address(0));
    }

    function test_deletedPet_canStillGetItsMoney() public {
        start(alice, 1_000 ether, 3, 5);
        days_(alice, 3);
        vm.prank(alice);
        pet.deleteUser();
        pl.settle(alice);
        assertEq(gd.balanceOf(alice), 10_000 ether);
    }

    /// Random players, amounts and days: G$ is never created, lost or stuck,
    /// and one player's result never touches another's pledge.
    function testFuzz_moneyAlwaysAddsUp(uint256[4] memory amounts, uint8[4] memory targets, uint32 pattern) public {
        address[4] memory who;
        uint256 total;
        for (uint256 i; i < 4; i++) {
            who[i] = address(uint160(0xBEEF00 + i));
            amounts[i] = bound(amounts[i], 10 ether, 100_000 ether);
            total += amounts[i];
            gd.mint(who[i], amounts[i]);
            vm.startPrank(who[i]);
            gd.approve(address(pl), amounts[i]);
            pl.start(amounts[i], bound(targets[i], 3, 7), 7, 10 minutes);
            vm.stopPrank();
        }
        for (uint256 d; d < 8; d++) {
            for (uint256 i; i < 4; i++) if ((pattern >> (d * 4 + i)) & 1 == 1) focus(who[i], 10 minutes);
            skip(1 days);
        }
        for (uint256 i; i < 4; i++) {
            (uint256 done, uint256 target,, bool can) = pl.progress(who[i]);
            assertTrue(can);
            pl.settle(who[i]);
            assertEq(gd.balanceOf(who[i]), amounts[i] * done / target);
            assertGe(gd.balanceOf(address(pl)), pl.totalPledged());
        }
        assertEq(gd.balanceOf(address(pl)), 0);
        uint256 out = gd.balanceOf(ubi);
        for (uint256 i; i < 4; i++) out += gd.balanceOf(who[i]);
        assertEq(out, total);
    }
}
