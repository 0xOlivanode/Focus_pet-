// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {Base} from "./helpers/Base.sol";
import {FocusPet} from "../contracts/FocusPet.sol";

/// Power-ups and spirits: items whose effect the owner describes with setPower.
contract PowerUpsTest is Base {
    function power(uint16 boostHours, uint16 calmDays, uint8 shields, uint8 xpPercent) internal pure returns (FocusPet.Power memory) {
        return FocusPet.Power(boostHours, calmDays, shields, xpPercent);
    }

    function calm(address who) internal view returns (uint256 ends) {
        (,,,, ends,) = pet.getStatus(who);
    }

    function spiritXp(address who) internal view returns (uint256 percent) {
        (,,,,, percent) = pet.getStatus(who);
    }

    function sell(string memory id, FocusPet.Power memory what) internal {
        vm.startPrank(owner);
        pet.setPower(id, what);
        pet.setItem(id, 10 ether, 100_000, 0, 0, NONE);
        vm.stopPrank();
    }

    function buy(address who, string memory id) internal {
        vm.prank(who);
        pet.buyWithG(id, who, 10 ether);
    }

    function spirit(string memory id, uint8 percent) internal {
        vm.startPrank(owner);
        pet.addCosmetic(id, 10 ether, 0, 0, 0, NONE);
        pet.setPower(id, power(0, 0, 0, percent));
        vm.stopPrank();
    }

    function xpFor(address who, uint256 duration) internal returns (uint256) {
        uint256 before = p(who).xp;
        focus(who, duration);
        return p(who).xp - before;
    }

    function test_onePurchaseCanDoSeveralThings() public {
        focus(alice, 600);
        sell("exam_kit", power(72, 3, 2, 0));
        buy(alice, "exam_kit");
        assertEq(p(alice).boostEndTime, block.timestamp + 72 hours);
        assertEq(p(alice).shieldCount, 2);
        assertEq(calm(alice), block.timestamp + 3 days);
        buy(alice, "exam_kit"); // a second one adds to the first
        assertEq(p(alice).boostEndTime, block.timestamp + 144 hours);
        assertEq(p(alice).shieldCount, 4);
        assertEq(calm(alice), block.timestamp + 6 days);
    }

    function test_calm_holdsHealth_thenDecayGoesOn() public {
        focus(alice, 600);
        sell("cryo", power(0, 7, 0, 0));
        buy(alice, "cryo");
        skip(7 days);
        (uint256 health,,,,,) = pet.getStatus(alice);
        assertEq(health, 100);
        skip(2 days);
        (health,,,,,) = pet.getStatus(alice);
        assertEq(health, 80);
        focus(alice, 600);
        assertEq(p(alice).health, 85);
        skip(1 days);
        (health,,,,,) = pet.getStatus(alice);
        assertEq(health, 75);
    }

    function test_calm_doesNotGiveBackHealthLostBefore() public {
        focus(alice, 600);
        sell("cryo", power(0, 7, 0, 0));
        skip(3 days);
        buy(alice, "cryo");
        assertEq(p(alice).health, 70);
        skip(5 days);
        (uint256 health,,,,,) = pet.getStatus(alice);
        assertEq(health, 70);
    }

    function test_calm_survivesActionsWhileItRuns() public {
        focus(alice, 600);
        sell("cryo", power(0, 7, 0, 0));
        buy(alice, "cryo");
        skip(3 days);
        focus(alice, 600);
        skip(4 days);
        (uint256 health,,,,,) = pet.getStatus(alice);
        assertEq(health, 100);
        skip(1 days);
        (health,,,,,) = pet.getStatus(alice);
        assertEq(health, 90);
    }

    function test_powerUpsCanBeGifted() public {
        focus(alice, 600);
        focus(bob, 600);
        sell("cryo", power(0, 7, 0, 0));
        vm.prank(alice);
        pet.buyWithG("cryo", bob, 10 ether);
        assertEq(calm(bob), block.timestamp + 7 days);
        assertEq(calm(alice), 0);
    }

    function test_aPowerUpWithoutAPriceIsNotForSale() public {
        focus(alice, 600);
        vm.prank(owner);
        pet.setPower("cryo", power(0, 7, 0, 0));
        vm.startPrank(alice);
        vm.expectRevert(FocusPet.NotForSale.selector);
        pet.buyWithG("cryo", alice, 10 ether);
        vm.expectRevert(FocusPet.NotClaimable.selector);
        pet.claimCosmetic("cryo");
        vm.stopPrank();
    }

    function test_setPower_limits() public {
        vm.prank(alice);
        vm.expectRevert();
        pet.setPower("cryo", power(0, 7, 0, 0));

        vm.startPrank(owner);
        pet.addCosmetic("owl", 10 ether, 0, 0, 0, NONE);
        vm.expectRevert(FocusPet.InvalidId.selector);
        pet.setPower("FOOD", power(1, 0, 0, 0));
        vm.expectRevert(FocusPet.InvalidId.selector);
        pet.setPower("", power(1, 0, 0, 0));
        vm.expectRevert(FocusPet.CosmeticsOnly.selector);
        pet.setPower("nothing", power(0, 0, 0, 0));
        vm.expectRevert(FocusPet.CosmeticsOnly.selector);
        pet.setPower("mixed", power(1, 0, 0, 5));
        vm.expectRevert(FocusPet.CosmeticsOnly.selector);
        pet.setPower("owl", power(1, 0, 0, 5));
        vm.expectRevert(FocusPet.TooLong.selector);
        pet.setPower("owl", power(0, 0, 0, 11));
        vm.expectRevert(FocusPet.TooLong.selector);
        pet.setPower("x", power(721, 0, 0, 0));
        vm.expectRevert(FocusPet.TooLong.selector);
        pet.setPower("x", power(0, 31, 0, 0));
        vm.expectRevert(FocusPet.TooLong.selector);
        pet.setPower("x", power(0, 0, 11, 0));
        pet.setPower("x", power(1, 0, 0, 0));
        vm.expectRevert(FocusPet.ItemExists.selector);
        pet.addCosmetic("x", 10 ether, 0, 0, 0, NONE);
        vm.stopPrank();
    }

    function test_spirit_lendsXpOnlyWhileWorn() public {
        spirit("owl", 5);
        focus(alice, 1_000);
        skip(1 hours);
        assertEq(xpFor(alice, 1_000), 1_000);
        buy(alice, "owl"); // worn at once
        skip(1 hours);
        assertEq(xpFor(alice, 1_000), 1_050);
        vm.prank(alice);
        pet.toggleCosmetic("owl");
        skip(1 hours);
        assertEq(xpFor(alice, 1_000), 1_000);
    }

    function test_spirits_doNotAddUp_theLastOneCounts() public {
        spirit("owl", 5);
        spirit("fox", 3);
        focus(alice, 1_000);
        buy(alice, "owl");
        buy(alice, "fox");
        skip(1 hours);
        assertEq(xpFor(alice, 1_000), 1_030);
        vm.prank(alice);
        pet.toggleCosmetic("owl"); // taking off one that isn't active changes nothing
        skip(1 hours);
        assertEq(xpFor(alice, 1_000), 1_030);
        vm.prank(alice);
        pet.toggleCosmetic("owl");
        skip(1 hours);
        assertEq(xpFor(alice, 1_000), 1_050);
    }

    function test_theyMoveWithThePet_andGoWhenItIsDeleted() public {
        spirit("owl", 5);
        sell("cryo", power(0, 7, 0, 0));
        focus(alice, 1_000);
        buy(alice, "owl");
        buy(alice, "cryo");
        address to = address(0xCAFE);
        vm.prank(alice);
        pet.migratePet(to);
        assertEq(spiritXp(to), 5);
        assertGt(calm(to), block.timestamp);
        assertEq(spiritXp(alice), 0);
        assertEq(calm(alice), 0);
        vm.prank(to);
        pet.deleteUser();
        assertEq(spiritXp(to), 0);
        assertEq(calm(to), 0);
    }
}
