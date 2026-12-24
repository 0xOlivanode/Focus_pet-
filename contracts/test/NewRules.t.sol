// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {Base} from "./helpers/Base.sol";
import {MockGoodDollar} from "./helpers/Mocks.sol";
import {FocusPet} from "../contracts/FocusPet.sol";
import {PetRules} from "../contracts/PetRules.sol";

contract ShopTest is Base {
    function setUp() public override {
        super.setUp();
        gd.mint(bob, 5_000 ether); // bob never approves anything
    }

    function pay(address who, string memory item, address to, uint256 amount) internal {
        vm.prank(who);
        gd.transferAndCall(address(pet), amount, abi.encode(item, to));
    }

    function price(string memory id) internal view returns (uint256) {
        return pet.getItem(id).gPrice;
    }

    // ── Prices can't be cheated ──────────────────────────────────────────────

    function test_crownCannotBeTakenForFree() public {
        focus(alice, 1);
        vm.startPrank(alice);
        vm.expectRevert(FocusPet.PriceTooLow.selector);
        pet.buyCosmetic("crown", 0);
        vm.expectRevert(FocusPet.PriceTooLow.selector);
        pet.buyCosmetic("crown", 499);
        vm.expectRevert(FocusPet.PriceTooLow.selector);
        pet.buyCosmeticWithUSDT("crown", 1);
        vm.expectRevert(FocusPet.NotClaimable.selector);
        pet.claimCosmetic("crown");
        vm.expectRevert(); // overflow
        pet.buyCosmetic("crown", type(uint256).max / 1e18 + 1);
        vm.stopPrank();
        assertFalse(pet.ownedCosmetics(alice, "crown"));
    }

    function test_offeringMoreOnlyChargesThePrice() public {
        vm.startPrank(alice);
        pet.buyCosmetic("crown", 9_000);
        pet.buyCosmeticWithUSDT("sunglasses", 50e6);
        vm.stopPrank();
        assertEq(gd.balanceOf(alice), 9_500 ether);
        assertEq(usdt.balanceOf(treasury), 500_000);
    }

    function test_unknownItemsCannotBeBought() public {
        vm.startPrank(alice);
        vm.expectRevert(FocusPet.UnknownItem.selector);
        pet.buyCosmetic("hat", 1_000);
        vm.expectRevert(FocusPet.UnknownItem.selector);
        pet.buyCosmetic("FOOD", 1_000);
        vm.expectRevert(FocusPet.UnknownItem.selector);
        pet.buyCosmeticWithUSDT("Crown", 50e6);
        vm.expectRevert(FocusPet.UnknownItem.selector);
        pet.buyWithG("", alice, 1_000 ether);
        vm.stopPrank();
    }

    function test_cannotPayTwiceForTheSameCosmetic() public {
        vm.startPrank(alice);
        pet.buyCosmetic("crown", 500);
        vm.expectRevert(FocusPet.AlreadyOwned.selector);
        pet.buyCosmetic("crown", 500);
        vm.expectRevert(FocusPet.AlreadyOwned.selector);
        pet.buyCosmeticWithUSDT("crown", 5_000_000);
        vm.stopPrank();
    }

    function test_usdtCosmeticsGetTheDiscountTheAppShows() public {
        vm.prank(owner);
        pet.setLaunchDiscount(3000, START + 1 days);
        vm.prank(alice);
        pet.buyCosmeticWithUSDT("crown", 5_000_000);
        assertEq(usdt.balanceOf(treasury), 3_500_000);
    }

    // ── One-step G$ payment ──────────────────────────────────────────────────

    function test_oneStep_buysEverythingWithoutApproval() public {
        focus(bob, 600);
        skip(5 days);
        pay(bob, "FOOD", bob, 10 ether);
        assertEq(p(bob).health, 70);
        pay(bob, "SUPER_FOOD", bob, 30 ether);
        assertEq(p(bob).health, 100);
        pay(bob, "ENERGY_DRINK", bob, 25 ether);
        assertEq(p(bob).boostEndTime, block.timestamp + 1 days);
        pay(bob, "SHIELD", bob, 100 ether);
        assertEq(p(bob).shieldCount, 1);
        pay(bob, "sunglasses", bob, 50 ether);
        pay(bob, "crown", bob, 500 ether);
        assertTrue(pet.ownedCosmetics(bob, "crown"));
        assertEq(gd.balanceOf(bob), 4_285 ether);
        assertEq(gd.balanceOf(ubi), 71.5 ether);
        assertEq(gd.balanceOf(treasury), 643.5 ether);
        assertEq(gd.balanceOf(address(pet)), 0);
        assertEq(pet.totalVolumeG$(), 715 ether);
    }

    function test_oneStep_anyProblemRefundsEverything() public {
        vm.startPrank(bob);
        vm.expectRevert(FocusPet.WrongAmount.selector);
        gd.transferAndCall(address(pet), 9 ether, abi.encode("FOOD", bob));
        vm.expectRevert(FocusPet.WrongAmount.selector);
        gd.transferAndCall(address(pet), 11 ether, abi.encode("FOOD", bob));
        vm.expectRevert(FocusPet.UnknownItem.selector);
        gd.transferAndCall(address(pet), 10 ether, abi.encode("hat", bob));
        vm.expectRevert();
        gd.transferAndCall(address(pet), 10 ether, "");
        vm.stopPrank();
        assertEq(gd.balanceOf(bob), 5_000 ether);
        assertEq(p(bob).birthTime, 0);
    }

    function test_aFakeTokenCannotBuyAnything() public {
        MockGoodDollar fake = new MockGoodDollar();
        fake.mint(bob, 500 ether);
        vm.startPrank(bob);
        vm.expectRevert(FocusPet.OnlyG.selector);
        fake.transferAndCall(address(pet), 500 ether, abi.encode("crown", bob));
        vm.expectRevert(FocusPet.OnlyG.selector);
        pet.onTokenTransfer(bob, 500 ether, abi.encode("crown", bob));
        vm.stopPrank();
    }

    // ── Gifts ────────────────────────────────────────────────────────────────

    function test_giftFeedsAFriendAndCreditsTheGiver() public {
        focus(alice, 600);
        focus(bob, 600);
        skip(5 days);
        vm.expectEmit(address(pet));
        emit FocusPet.ItemGifted(bob, alice, "FOOD");
        pay(bob, "FOOD", alice, 10 ether);
        assertEq(p(alice).health, 70);
        assertEq(p(bob).totalDonated, 1 ether);
        assertEq(p(alice).totalDonated, 0);
        assertEq(p(bob).lastInteraction, START); // the giver's pet isn't touched
    }

    function test_giftWithUsdt_andCosmetic() public {
        focus(bob, 600);
        vm.prank(alice);
        pet.buyWithUSDT("crown", bob, 5_000_000);
        assertTrue(pet.ownedCosmetics(bob, "crown"));
        assertFalse(pet.ownedCosmetics(alice, "crown"));
        assertEq(p(alice).birthTime, 0);
    }

    function test_giftNeedsAFriendWithAPet() public {
        vm.prank(alice);
        vm.expectRevert(FocusPet.FriendHasNoPet.selector);
        pet.buyWithG("FOOD", bob, 10 ether);
    }

    // ── Catalogue ────────────────────────────────────────────────────────────

    function test_ownerChangesPrices_andBuyersKeepTheirLimit() public {
        vm.prank(owner);
        pet.setItem("crown", 800 ether, 8_000_000, 0, 0, NONE);
        vm.startPrank(alice);
        vm.expectRevert(FocusPet.PriceTooLow.selector);
        pet.buyCosmetic("crown", 500);
        vm.expectRevert(FocusPet.PriceTooLow.selector);
        pet.buyWithG("crown", alice, 500 ether);
        pet.buyWithG("crown", alice, 800 ether);
        vm.stopPrank();
        assertEq(gd.balanceOf(alice), 9_200 ether);
    }

    function test_pricesWithWrongDecimalsAreRefused() public {
        vm.startPrank(owner);
        vm.expectRevert(FocusPet.CheckGDecimals.selector);
        pet.setItem("FOOD", 12, 100_000, 0, 0, NONE);
        vm.expectRevert(FocusPet.CheckUSDTDecimals.selector);
        pet.setItem("FOOD", 12 ether, 1 ether, 0, 0, NONE);
        vm.expectRevert(FocusPet.CosmeticsOnly.selector);
        pet.setItem("FOOD", 12 ether, 100_000, 5, 0, NONE);
        vm.expectRevert(FocusPet.UnknownItem.selector);
        pet.setItem("FOOOD", 12 ether, 100_000, 0, 0, NONE);
        vm.stopPrank();
    }

    function test_zeroPriceMeansNotSoldInThatCurrency() public {
        vm.prank(owner);
        pet.setItem("FOOD", 0, 100_000, 0, 0, NONE);
        vm.startPrank(alice);
        vm.expectRevert(FocusPet.NotForSale.selector);
        pet.buyFood();
        pet.buyFoodWithUSDT();
        vm.stopPrank();
    }

    function test_newCosmetic_limitedSupplyAndEndDate() public {
        vm.prank(owner);
        pet.addCosmetic("santa_hat", 200 ether, 0, 1, uint40(START + 7 days), NONE);
        vm.prank(alice);
        pet.buyWithG("santa_hat", alice, 200 ether);
        vm.prank(bob);
        vm.expectRevert(FocusPet.SoldOut.selector);
        gd.transferAndCall(address(pet), 200 ether, abi.encode("santa_hat", bob));

        // Raising the supply keeps the number already sold.
        vm.prank(owner);
        pet.setItem("santa_hat", 200 ether, 0, 2, uint40(START + 7 days), NONE);
        assertEq(pet.getItem("santa_hat").sold, 1);
        skip(7 days + 1);
        vm.prank(bob);
        vm.expectRevert(FocusPet.NoLongerAvailable.selector);
        gd.transferAndCall(address(pet), 200 ether, abi.encode("santa_hat", bob));
    }

    function test_addCosmetic_cannotReplaceAnything() public {
        vm.startPrank(owner);
        vm.expectRevert(FocusPet.InvalidId.selector);
        pet.addCosmetic("crown", 1 ether, 0, 0, 0, NONE);
        vm.expectRevert(FocusPet.InvalidId.selector);
        pet.addCosmetic("FOOD", 1 ether, 0, 0, 0, NONE);
        pet.addCosmetic("hat", 1 ether, 0, 0, 0, NONE);
        vm.expectRevert(FocusPet.ItemExists.selector);
        pet.addCosmetic("hat", 1 ether, 0, 0, 0, NONE);
        vm.expectRevert(FocusPet.InvalidId.selector);
        pet.addCosmetic("", 1 ether, 0, 0, 0, NONE);
        vm.stopPrank();
    }

    function test_earnedCosmetic_needsTheStreak() public {
        vm.prank(owner);
        pet.addCosmetic("week_medal", 0, 0, 0, 0, FocusPet.Needs(7, 0, 0));
        for (uint256 i; i < 6; i++) {
            focus(alice, 600);
            skip(1 days);
        }
        vm.startPrank(alice);
        vm.expectRevert(FocusPet.StreakTooShort.selector);
        pet.claimCosmetic("week_medal");
        vm.expectRevert(FocusPet.NotForSale.selector);
        pet.buyWithG("week_medal", alice, 1 ether);
        pet.focusSession(600);
        skip(30 days); // the streak is lost, the achievement isn't
        pet.focusSession(600);
        assertEq(p(alice).streak, 1);
        pet.claimCosmetic("week_medal");
        vm.expectRevert(FocusPet.AlreadyOwned.selector);
        pet.claimCosmetic("week_medal");
        vm.stopPrank();
    }

    function test_lockedItem_cannotBeBoughtOrGiftedBeforeTheStage() public {
        vm.prank(owner);
        pet.addCosmetic("horns", 100 ether, 1_000_000, 0, 0, FocusPet.Needs(0, 1_000, 0));
        focus(alice, 600); // 600 XP
        vm.startPrank(alice);
        vm.expectRevert(FocusPet.NotUnlockedYet.selector);
        pet.buyWithG("horns", alice, 100 ether);
        vm.expectRevert(FocusPet.NotUnlockedYet.selector);
        pet.buyWithUSDT("horns", alice, 1_000_000);
        vm.stopPrank();
        // A friend can't get around the lock with a gift, and keeps their money.
        uint256 before = gd.balanceOf(bob);
        vm.prank(bob);
        vm.expectRevert(FocusPet.NotUnlockedYet.selector);
        gd.transferAndCall(address(pet), 100 ether, abi.encode("horns", alice));
        assertEq(gd.balanceOf(bob), before);

        skip(1 hours);
        focus(alice, 600);
        assertGe(p(alice).xp, 1_000);
        vm.prank(alice);
        pet.buyWithG("horns", alice, 100 ether);
        assertTrue(pet.ownedCosmetics(alice, "horns"));
    }

    function test_perk_isFreeOnceTheFocusTimeIsReached() public {
        vm.prank(owner);
        pet.addCosmetic("hour_buddy", 0, 0, 0, 0, FocusPet.Needs(0, 0, 1 hours));
        focus(alice, 3_599);
        vm.prank(alice);
        vm.expectRevert(FocusPet.NotUnlockedYet.selector);
        pet.claimCosmetic("hour_buddy");
        skip(1 hours);
        focus(alice, 30);
        vm.prank(alice);
        pet.claimCosmetic("hour_buddy");
        assertTrue(pet.ownedCosmetics(alice, "hour_buddy"));
    }

    function test_onlyCosmeticsCanBeLocked() public {
        vm.startPrank(owner);
        vm.expectRevert(FocusPet.CosmeticsOnly.selector);
        pet.setItem("FOOD", 12 ether, 100_000, 0, 0, FocusPet.Needs(0, 1, 0));
        vm.expectRevert(FocusPet.CosmeticsOnly.selector);
        pet.setItem("REVIVE", 12 ether, 100_000, 0, 0, FocusPet.Needs(0, 0, 1));
        vm.stopPrank();
    }

    function test_addedCosmeticsMoveAndDeleteWithThePet() public {
        vm.prank(owner);
        pet.addCosmetic("hat", 5 ether, 0, 0, 0, NONE);
        vm.startPrank(alice);
        pet.buyWithG("hat", alice, 5 ether);
        pet.buyCosmetic("crown", 500);
        pet.toggleCosmetic("hat");
        pet.migratePet(bob);
        vm.stopPrank();
        assertTrue(pet.ownedCosmetics(bob, "hat"));
        assertFalse(pet.isCosmeticEquipped(bob, "hat"));
        assertTrue(pet.isCosmeticEquipped(bob, "crown"));
        assertFalse(pet.ownedCosmetics(alice, "hat"));
        assertEq(pet.ownedCosmeticIds(alice).length, 0);
        vm.prank(bob);
        pet.deleteUser();
        assertFalse(pet.ownedCosmetics(bob, "hat"));
        assertEq(pet.ownedCosmeticIds(bob).length, 0);
    }

    function test_pausingSalesNeverStopsFocusing() public {
        vm.prank(owner);
        pet.setShopPaused(true, false);
        vm.startPrank(alice);
        vm.expectRevert(FocusPet.ShopIsPaused.selector);
        pet.buyFood();
        pet.buyFoodWithUSDT();
        pet.focusSession(600);
        vm.stopPrank();
        vm.prank(bob);
        vm.expectRevert(FocusPet.ShopIsPaused.selector);
        gd.transferAndCall(address(pet), 10 ether, abi.encode("FOOD", bob));
    }
}

contract HealthTest is Base {
    function test_reviveWorksOnAStarvedPet() public {
        focus(alice, 600);
        skip(30 days);
        (uint256 health,,,,,) = pet.getStatus(alice);
        assertEq(health, 0);
        vm.startPrank(alice);
        pet.revivePetWithUSDT();
        assertEq(p(alice).health, 50);
        vm.expectRevert(FocusPet.PetIsAlive.selector);
        pet.revivePet();
        vm.stopPrank();
        assertEq(usdt.balanceOf(treasury), 250_000); // the failed second one cost nothing
    }

    function test_foodStillBringsAStarvedPetBack() public {
        focus(alice, 600);
        skip(30 days);
        vm.startPrank(alice);
        pet.buyShield(); // brings stored health to 0; food must still work after it
        pet.buyFood();
        vm.stopPrank();
        assertEq(p(alice).health, 20);
    }

    function test_togglingACosmeticDoesNotStopTheDecay() public {
        vm.startPrank(alice);
        pet.buyCosmetic("crown", 500);
        for (uint256 i; i < 10; i++) {
            skip(12 hours);
            pet.toggleCosmetic("crown");
        }
        vm.stopPrank();
        (uint256 health,,,,,) = pet.getStatus(alice);
        assertEq(health, 50);
    }
}

contract SessionLimitsTest is Base {
    function test_impossibleLengthsAreRejected() public {
        focus(alice, 1);
        uint256[5] memory bad = [uint256(0), 1, 29, 2 hours + 1, type(uint256).max];
        for (uint256 i; i < bad.length; i++) {
            vm.prank(alice);
            vm.expectRevert(FocusPet.InvalidSessionLength.selector);
            pet.focusSession(bad[i]);
        }
        vm.prank(bob);
        vm.expectRevert(FocusPet.InvalidSessionLength.selector);
        pet.focusSession(1e30);
    }

    function test_backToBackRealSessionsWork() public {
        for (uint256 i; i < 12; i++) {
            skip(2 hours);
            focus(alice, 2 hours);
        }
        assertEq(p(alice).totalFocusTime, 24 hours);
    }

    function test_aLateSessionCanStillBeSavedNextToANewOne() public {
        focus(alice, 2 hours);
        focus(alice, 2 hours);
        assertEq(p(alice).totalFocusTime, 4 hours);
    }

    function test_spammingIsRejected_andTheSessionCanBeSavedLater() public {
        focus(alice, 2 hours);
        focus(alice, 2 hours);
        vm.prank(alice);
        vm.expectRevert(FocusPet.SessionOverlapsAnother.selector);
        pet.focusSession(600);
        skip(600);
        focus(alice, 600);
    }

    function test_movingOrDeletingDoesNotResetTheLimit() public {
        focus(alice, 2 hours);
        focus(alice, 2 hours);
        vm.prank(alice);
        pet.migratePet(bob);
        vm.startPrank(bob);
        vm.expectRevert(FocusPet.SessionOverlapsAnother.selector);
        pet.focusSession(600);
        pet.deleteUser();
        vm.expectRevert(FocusPet.SessionOverlapsAnother.selector);
        pet.focusSession(600);
        vm.stopPrank();
    }

    /// Whatever anyone tries, recorded focus time can't outrun the clock.
    function testFuzz_focusTimeNeverExceedsRealTime(uint256[20] memory gaps, uint256[20] memory lengths) public {
        for (uint256 i; i < 20; i++) {
            skip(bound(gaps[i], 0, 3 hours));
            vm.prank(alice);
            try pet.focusSession(bound(lengths[i], 0, 3 hours)) {} catch {}
        }
        assertLe(p(alice).totalFocusTime, block.timestamp - START + 4 hours);
    }
}

contract StreamTest is Base {
    int96 constant TOP = 38000e9;

    function test_openingAStreamJustToSaveGivesNoBoost() public {
        focus(alice, 1);
        skip(1 hours);
        forwarder.openStream(alice, TOP);
        focus(alice, 3600);
        assertEq(p(alice).xp, 3601);
        skip(1 hours);
        focus(alice, 3600); // now it really ran during the session
        assertEq(p(alice).xp, 3601 + 6120);
    }

    function test_impactCountsOnlyTimeTheStreamRan() public {
        focus(alice, 1);
        skip(365 days);
        forwarder.openStream(alice, 1e24);
        focus(alice, 600);
        assertEq(p(alice).totalDonated, 0);
        skip(10);
        vm.prank(alice);
        pet.buyShieldWithUSDT();
        assertEq(p(alice).totalDonated, 10 * 1e24);
    }

    function test_superfluidOutageDoesNotStopTheApp() public {
        forwarder.setBroken(true);
        focus(alice, 600);
        vm.prank(alice);
        pet.buyFood();
        assertEq(p(alice).xp, 600);
    }
}

contract StreakTest is Base {
    function run(address who, uint256 n) internal {
        for (uint256 i; i < n; i++) {
            focus(who, 600);
            skip(1 days);
        }
    }

    function test_milestoneShield_onlyTheFirstTime() public {
        run(alice, 7);
        assertEq(p(alice).streak, 7);
        assertEq(p(alice).shieldCount, 1);
        skip(3 days); // shield saves it once
        focus(alice, 600);
        assertEq(p(alice).streak, 7);
        assertEq(p(alice).shieldCount, 0);
        skip(20 days);
        run(alice, 7);
        assertEq(p(alice).streak, 7);
        assertEq(p(alice).shieldCount, 0);
        assertEq(pet.bestStreak(alice), 7);
    }

    function test_oneShieldCoversSevenMissedDays_andIsNotWastedOnMore() public {
        run(alice, 7);
        skip(7 days); // 7 missed days
        focus(alice, 600);
        assertEq(p(alice).streak, 7);
        assertEq(p(alice).shieldCount, 0);
        run(bob, 7);
        skip(8 days);
        focus(bob, 600);
        assertEq(p(bob).streak, 1);
        assertEq(p(bob).shieldCount, 1);
    }

    function test_repair_restoresTheLostStreak() public {
        run(alice, 5);
        skip(2 days);
        focus(alice, 600);
        assertEq(p(alice).streak, 1);
        (,,, uint256 repairable,,) = pet.getStatus(alice);
        assertEq(repairable, 5);
        vm.startPrank(alice);
        pet.buyWithG("STREAK_REPAIR", alice, 150 ether);
        assertEq(p(alice).streak, 6);
        assertEq(pet.bestStreak(alice), 6);
        vm.expectRevert(FocusPet.NoStreakToRepair.selector);
        pet.buyWithG("STREAK_REPAIR", alice, 150 ether);
        vm.stopPrank();
    }

    function test_repairThatPassesAMilestoneStillEarnsTheShield() public {
        run(alice, 6);
        skip(2 days);
        focus(alice, 600); // 6-day streak lost, back to 1
        vm.prank(alice);
        pet.buyWithG("STREAK_REPAIR", alice, 150 ether);
        assertEq(p(alice).streak, 7);
        assertEq(p(alice).shieldCount, 1);
        skip(1 days);
        focus(alice, 600);
        assertEq(p(alice).shieldCount, 1); // only once
    }

    function test_repair_expires_andNotForLongAbsences() public {
        run(alice, 5);
        skip(2 days);
        focus(alice, 600);
        skip(3 days + 1);
        vm.prank(alice);
        vm.expectRevert(FocusPet.NoStreakToRepair.selector);
        pet.buyWithG("STREAK_REPAIR", alice, 150 ether);

        run(bob, 5);
        skip(30 days);
        focus(bob, 600);
        (,,, uint256 repairable,,) = pet.getStatus(bob);
        assertEq(repairable, 0);
    }
}

contract ReferralTest is Base {
    address carol = makeAddr("carol");

    function setUp() public override {
        super.setUp();
        focus(alice, 600);
        skip(1);
    }

    function test_hatchWithNameAndReferrer_thenBothGetAShield() public {
        vm.prank(bob);
        pet.hatch("bobby", "Rex", alice);
        assertEq(p(bob).username, "bobby");
        assertEq(pet.referredBy(bob), alice);
        for (uint256 i; i < 3; i++) {
            assertEq(p(alice).shieldCount, 0);
            skip(i == 0 ? 0 : 1 days);
            focus(bob, 600);
        }
        assertEq(p(alice).shieldCount, 1);
        assertEq(p(bob).shieldCount, 1);
        skip(1 days);
        focus(bob, 600);
        assertEq(p(alice).shieldCount, 1);
    }

    function test_invalidReferrals() public {
        vm.startPrank(bob);
        vm.expectRevert(FocusPet.InvalidReferrer.selector);
        pet.hatch("", "", bob);
        vm.expectRevert(FocusPet.InvalidReferrer.selector);
        pet.hatch("", "", carol);
        pet.hatch("", "", address(0));
        pet.setReferrer(alice);
        vm.expectRevert(FocusPet.ReferrerAlreadySet.selector);
        pet.setReferrer(alice);
        vm.expectRevert(FocusPet.AlreadyHaveAPet.selector);
        pet.hatch("", "", alice);
        vm.stopPrank();
        vm.prank(alice); // the older player can't be "invited" by the newer one
        vm.expectRevert(FocusPet.InvalidReferrer.selector);
        pet.setReferrer(bob);
        skip(8 days);
        vm.prank(alice);
        vm.expectRevert(FocusPet.TooLate.selector);
        pet.setReferrer(bob);
    }

    function test_deletingAndHatchingAgainCannotRepeatTheReward() public {
        vm.prank(bob);
        pet.hatch("", "", alice);
        for (uint256 i; i < 3; i++) {
            focus(bob, 600);
            skip(1 days);
        }
        vm.startPrank(bob);
        pet.deleteUser();
        vm.expectRevert(FocusPet.ReferrerAlreadySet.selector);
        pet.hatch("", "", alice);
        vm.stopPrank();
    }

    function test_rewardsPerReferrerAreCapped() public {
        for (uint160 i = 1; i <= 21; i++) {
            address friend = address(0xF00D0000 + i);
            vm.prank(friend);
            pet.hatch("", "", alice);
        }
        for (uint256 d; d < 3; d++) {
            for (uint160 i = 1; i <= 21; i++) focus(address(0xF00D0000 + i), 600);
            skip(1 days);
        }
        assertEq(p(alice).shieldCount, 20);
    }
}

contract NamesAndAdminTest is Base {
    function setUp() public override {
        super.setUp();
        focus(alice, 600);
        focus(bob, 600);
    }

    function name(address who, string memory n) internal {
        vm.prank(who);
        pet.setNames(n, "Rex");
    }

    function test_strangersCannotLowerTheUserCount() public {
        vm.prank(makeAddr("stranger"));
        vm.expectRevert(FocusPet.NoPetFound.selector);
        pet.deleteUser();
        assertEq(pet.totalUsers(), 2);
    }

    function test_lookAlikeNamesAreRefused() public {
        name(alice, "Satoshi");
        string[3] memory same = ["Satoshi", "satoshi", "SATOSHI"];
        for (uint256 i; i < 3; i++) {
            vm.prank(bob);
            vm.expectRevert(FocusPet.UsernameTaken.selector);
            pet.setNames(same[i], "Rex");
        }
        string[5] memory bad = ["sa", unicode"sаtoshi", "sat oshi", "satoshi\n", "aaaaaaaaaabbbbbbbbbbccccccccccddd"];
        for (uint256 i; i < 5; i++) {
            vm.prank(bob);
            vm.expectRevert(FocusPet.InvalidUsername.selector);
            pet.setNames(bad[i], "Rex");
        }
    }

    function test_namesAreReleased_soNobodyCanHoardThem() public {
        name(alice, "Satoshi");
        name(alice, "SATOSHI"); // own name, new case
        name(alice, "");
        assertEq(pet.usernameToAddress("satoshi"), address(0));
        name(bob, "satoshi");
        assertEq(pet.usernameToAddress("satoshi"), bob);
    }

    // Alice played long before the season and never came back; Bob wants her name.
    function _seasonAfter(uint256 away) internal {
        name(alice, "Satoshi");
        skip(away);
        vm.prank(owner);
        pet.startSeason();
    }

    function test_noNameIsUpForGrabsBeforeASeason() public {
        name(alice, "Satoshi");
        skip(1000 days);
        vm.prank(bob);
        vm.expectRevert(FocusPet.UsernameTaken.selector);
        pet.setNames("satoshi", "Rex");
    }

    function test_aNewSeasonFreesTheNamesOfPeopleLongGone() public {
        _seasonAfter(31 days);
        string memory petName = p(alice).petName;
        uint256 xp = p(alice).xp;
        name(bob, "satoshi");
        assertEq(pet.usernameToAddress("satoshi"), bob);
        assertEq(pet.usernameToAddress("Satoshi"), address(0)); // no second pet can look the same
        assertEq(p(alice).username, "");
        assertEq(p(alice).petName, petName);
        assertEq(p(alice).xp, xp);

        // Alice comes back: she plays on, without the name, and can't push Bob out.
        focus(alice, 600);
        vm.prank(alice);
        vm.expectRevert(FocusPet.UsernameTaken.selector);
        pet.setNames("Satoshi", "Nyx");
        name(alice, "alice_2");
        assertEq(pet.usernameToAddress("satoshi"), bob);
    }

    function test_recentPlayersGetTwoWeeksToComeBack() public {
        _seasonAfter(29 days);
        skip(14 days - 1);
        vm.prank(bob);
        vm.expectRevert(FocusPet.UsernameTaken.selector);
        pet.setNames("SATOSHI", "Rex");
        skip(1);
        name(bob, "SATOSHI");
        assertEq(pet.usernameToAddress("satoshi"), bob);
        assertEq(p(alice).username, "");
    }

    function test_whoeverPlaysInTheSeasonKeepsTheirName() public {
        _seasonAfter(200 days);
        focus(alice, 600);
        skip(300 days);
        vm.prank(bob);
        vm.expectRevert(FocusPet.UsernameTaken.selector);
        pet.setNames("satoshi", "Rex");
        assertEq(p(alice).username, "Satoshi");
    }

    function test_aNewPlayerCanHatchWithAnAbandonedName() public {
        _seasonAfter(60 days);
        address erin = makeAddr("erin");
        vm.expectEmit(address(pet));
        emit PetRules.NamesUpdated(alice, "", p(alice).petName); // so the rankings drop it too
        vm.prank(erin);
        pet.hatch("satoshi", "Rex", address(0));
        assertEq(pet.usernameToAddress("satoshi"), erin);
    }

    function test_losingANameDoesntStopSomeoneDeletingOrMoving() public {
        _seasonAfter(60 days);
        name(bob, "satoshi");
        vm.prank(alice);
        pet.migratePet(makeAddr("alice's new phone"));
        assertEq(pet.usernameToAddress("satoshi"), bob);
        vm.prank(makeAddr("alice's new phone"));
        pet.deleteUser();
        assertEq(pet.usernameToAddress("satoshi"), bob);
    }

    function test_adminClearsAnOffensiveNameButKeepsProgress() public {
        name(alice, "badword");
        vm.prank(owner);
        pet.adminClearNames(alice);
        assertEq(p(alice).username, "");
        assertEq(p(alice).petName, "Unnamed Egg");
        assertEq(p(alice).xp, 600);
        vm.prank(alice);
        vm.expectRevert();
        pet.adminClearNames(bob);
    }

    function test_ownershipMovesInTwoSteps_andCannotBeThrownAway() public {
        vm.startPrank(owner);
        vm.expectRevert(FocusPet.Disabled.selector);
        pet.renounceOwnership();
        pet.transferOwnership(alice);
        assertEq(pet.owner(), owner);
        vm.stopPrank();
        vm.prank(alice);
        pet.acceptOwnership();
        assertEq(pet.owner(), alice);
    }

    function test_ownerCannotSetAddressesThatWouldBreakTheApp() public {
        vm.startPrank(owner);
        vm.expectRevert(FocusPet.InvalidAddress.selector);
        pet.setCfaForwarder(alice);
        vm.expectRevert(FocusPet.InvalidAddress.selector);
        pet.setPledges(alice);
        vm.expectRevert(FocusPet.InvalidAddress.selector);
        pet.setTrustedForwarder(alice);
        vm.expectRevert(FocusPet.CheckUSDTDecimals.selector);
        pet.setUsdt(address(gd));
        pet.setCfaForwarder(address(0));
        vm.stopPrank();
    }

    function test_hatchWithOnlyAUsernameKeepsTheDefaultPetName() public {
        address erin = makeAddr("erin");
        vm.prank(erin);
        pet.hatch("erin_1", "", address(0));
        assertEq(p(erin).petName, "Unnamed Egg");
        assertEq(p(erin).username, "erin_1");
    }

    function test_aPetPushedOntoSomeoneCannotFixTheirReferrer() public {
        skip(1 hours);
        vm.startPrank(makeAddr("attacker"));
        pet.hatch("rude", "x", alice);
        address carol = makeAddr("carol");
        pet.migratePet(carol);
        vm.stopPrank();
        vm.startPrank(carol);
        pet.deleteUser();
        assertEq(pet.referredBy(carol), address(0));
        vm.stopPrank();
        address friend = makeAddr("friend");
        focus(friend, 1);
        skip(1);
        vm.prank(carol);
        pet.hatch("carol", "Rex", friend);
        assertEq(pet.referredBy(carol), friend);
    }

    function test_everyAdminFunctionIsOwnerOnly() public {
        bytes[13] memory calls = [
            abi.encodeCall(pet.setUbiPool, (alice)),
            abi.encodeCall(pet.setCfaForwarder, (alice)),
            abi.encodeCall(pet.setTreasury, (alice)),
            abi.encodeCall(pet.setUsdt, (alice)),
            abi.encodeCall(pet.setTrustedForwarder, (address(0))),
            abi.encodeCall(pet.setWelcomeBoost, (1)),
            abi.encodeCall(pet.setShopPaused, (true, true)),
            abi.encodeCall(pet.setPledges, (alice)),
            abi.encodeCall(pet.rescueToken, (gd, alice, 0)),
            abi.encodeCall(pet.setItem, ("FOOD", 1 ether, 0, 0, 0, NONE)),
            abi.encodeCall(pet.addCosmetic, ("hat", 1 ether, 0, 0, 0, NONE)),
            abi.encodeCall(pet.adminDeleteUser, (bob)),
            abi.encodeCall(pet.awardPledgeXp, (alice, 1e30))
        ];
        for (uint256 i; i < calls.length; i++) {
            vm.prank(alice);
            (bool ok,) = address(pet).call(calls[i]);
            assertFalse(ok);
        }
    }

    function test_ownerRecoversMistakenTransfers_andBadAddressesAreRefused() public {
        gd.mint(address(pet), 933 ether);
        vm.startPrank(owner);
        pet.rescueToken(gd, treasury, 933 ether);
        assertEq(gd.balanceOf(treasury), 933 ether);
        vm.expectRevert(FocusPet.InvalidAddress.selector);
        pet.setTreasury(address(0));
        vm.expectRevert(FocusPet.InvalidAddress.selector);
        pet.adminMigratePet(alice, address(0));
        vm.stopPrank();
    }

    function test_welcomeBoost() public {
        vm.prank(owner);
        pet.setWelcomeBoost(1 days);
        address carol = makeAddr("carol");
        focus(carol, 1);
        skip(600);
        focus(carol, 600);
        assertEq(p(carol).xp, 1202);
    }
}

contract SeasonTest is Base {
    function start() internal {
        vm.prank(owner);
        pet.startSeason();
    }

    // A player with progress, a paid item, a shield and a name.
    function veteran() internal {
        for (uint256 i; i < 8; i++) {
            focus(alice, 3_600);
            skip(1 days);
        }
        vm.startPrank(alice);
        pet.setNames("alice", "Rex");
        pet.buyCosmetic("crown", 500);
        pet.buyShield();
        vm.stopPrank();
    }

    function test_everyoneStartsAgain_andKeepsWhatTheyPaidFor() public {
        veteran();
        uint256 shields = p(alice).shieldCount;
        skip(1 days);
        start();
        focus(alice, 600);
        assertEq(p(alice).totalFocusTime, 600);
        assertLe(p(alice).xp, 1_200); // only this session, boosted at most
        assertEq(p(alice).streak, 1);
        assertEq(pet.bestStreak(alice), 1);
        assertEq(p(alice).health, 100);
        assertEq(p(alice).shieldCount, shields);
        assertEq(p(alice).petName, "Rex");
        assertEq(pet.usernameToAddress("alice"), alice);
        assertTrue(pet.ownedCosmetics(alice, "crown"));

        uint256 xp = p(alice).xp;
        skip(1 days);
        focus(alice, 600);
        assertGt(p(alice).xp, xp); // reset once, not every time
        assertEq(p(alice).streak, 2);
    }

    function test_oldProgressCannotUnlockNewItems() public {
        veteran();
        vm.startPrank(owner);
        pet.addCosmetic("horns", 0, 0, 0, 0, FocusPet.Needs(0, 1_000, 0));
        pet.addCosmetic("medal", 0, 0, 0, 0, FocusPet.Needs(7, 0, 0));
        pet.addCosmetic("cape", 10 ether, 0, 0, 0, FocusPet.Needs(0, 0, 3_600));
        pet.startSeason();
        vm.stopPrank();
        vm.startPrank(alice);
        vm.expectRevert(FocusPet.NotUnlockedYet.selector);
        pet.claimCosmetic("horns");
        vm.expectRevert(FocusPet.StreakTooShort.selector);
        pet.claimCosmetic("medal");
        vm.expectRevert(FocusPet.NotUnlockedYet.selector);
        pet.buyWithG("cape", alice, 10 ether);
        vm.stopPrank();
    }

    function test_nobodyPaysToReviveAResetPet() public {
        veteran();
        skip(30 days);
        start();
        vm.prank(alice);
        vm.expectRevert(FocusPet.PetIsAlive.selector);
        pet.revivePet();
    }

    function test_aLostStreakFromLastSeasonCannotBeBoughtBack() public {
        for (uint256 i; i < 5; i++) {
            focus(alice, 600);
            skip(1 days);
        }
        skip(2 days);
        focus(alice, 600); // streak lost, can be repaired
        start();
        skip(1);
        vm.prank(alice);
        vm.expectRevert(FocusPet.NoStreakToRepair.selector);
        pet.buyWithG("STREAK_REPAIR", alice, 150 ether);
    }

    function test_newPetsAreNotReset_andOnlyTheOwnerStartsSeasons() public {
        start();
        focus(alice, 600);
        skip(1 hours);
        uint256 xp = p(alice).xp;
        focus(alice, 600);
        assertGt(p(alice).xp, xp);
        vm.prank(alice);
        vm.expectRevert();
        pet.startSeason();
    }

    function test_aMovedPetIsStillReset() public {
        veteran();
        start();
        vm.prank(owner);
        pet.adminMigratePet(alice, address(0xCAFE));
        vm.prank(address(0xCAFE));
        pet.setNames("alice", "Rexy");
        assertEq(p(address(0xCAFE)).xp, 0);
        assertTrue(pet.ownedCosmetics(address(0xCAFE), "crown"));
    }
}
