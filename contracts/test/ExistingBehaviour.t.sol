// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {Base} from "./helpers/Base.sol";
import {FocusPet} from "../contracts/FocusPet.sol";
import {Pet} from "../contracts/PetRules.sol";

/// Behaviour the live app already depends on. These passed on the contract as
/// deployed in June 2026 and must keep passing after every change.
contract ExistingBehaviourTest is Base {
    // ── Hatching and focus sessions ──────────────────────────────────────────

    function test_firstSession_hatchesPet() public {
        focus(alice, 600);
        Pet memory a = p(alice);
        assertEq(a.birthTime, START);
        assertEq(a.petName, "Unnamed Egg");
        assertEq(a.xp, 600);
        assertEq(a.health, 100);
        assertEq(a.streak, 1);
        assertEq(a.totalFocusTime, 600);
        assertEq(pet.totalUsers(), 1);
        assertEq(pet.totalFocusSessions(), 1);
        assertEq(pet.totalGlobalFocusTime(), 600);
    }

    function test_theAppHatchesWithAOneSecondSession() public {
        // "Get pet" sends focusSession(1). New players can't start without it.
        focus(alice, 1);
        assertEq(p(alice).birthTime, START);
        assertEq(p(alice).health, 100);
        assertEq(pet.totalFocusSessions(), 1);
        skip(10 minutes);
        focus(alice, 600);
        assertEq(p(alice).xp, 601);
    }

    function test_session_acceptsEveryLengthTheAppOffers() public {
        // FocusTimer STEPS: 30 seconds up to 2 hours.
        uint256[5] memory mins10 = [uint256(5), 50, 100, 250, 1200];
        uint256 total;
        for (uint256 i; i < mins10.length; i++) {
            uint256 d = mins10[i] * 6;
            skip(d);
            focus(alice, d);
            total += d;
        }
        assertEq(p(alice).totalFocusTime, total);
    }

    function test_session_emitsEvent() public {
        vm.expectEmit(address(pet));
        emit FocusPet.FocusSessionRecorded(alice, 1500, 1500, 1500, 1, 100);
        focus(alice, 1500);
    }

    function test_streak_growsNextDay_andAddsXpBonus() public {
        focus(alice, 1000);
        skip(1 days);
        focus(alice, 1000);
        assertEq(p(alice).streak, 2);
        assertEq(p(alice).xp, 1000 + 1050); // 5% streak bonus
    }

    function test_streak_bonusStopsAt20Percent() public {
        for (uint256 i; i < 8; i++) {
            focus(alice, 1000);
            skip(1 days);
        }
        uint256 before = p(alice).xp;
        focus(alice, 1000);
        assertEq(p(alice).xp - before, 1200);
    }

    function test_streak_resetsAfterMissedDay_butShieldSavesIt() public {
        focus(alice, 600);
        skip(1 days);
        focus(alice, 600);
        vm.prank(alice);
        pet.buyShieldWithUSDT();

        skip(3 days);
        focus(alice, 600);
        assertEq(p(alice).streak, 2);
        assertEq(p(alice).shieldCount, 0);

        skip(3 days);
        focus(alice, 600);
        assertEq(p(alice).streak, 1);
    }

    function test_health_decays10PerDay_thenSessionAdds5() public {
        focus(alice, 600);
        skip(3 days);
        focus(alice, 600);
        assertEq(p(alice).health, 75);
    }

    function test_boost_doublesXpFor24Hours_andStacks() public {
        vm.startPrank(alice);
        pet.buyEnergyDrinkWithUSDT();
        assertEq(p(alice).boostEndTime, START + 1 days);
        pet.buyEnergyDrinkWithUSDT();
        assertEq(p(alice).boostEndTime, START + 2 days);
        vm.stopPrank();
        focus(alice, 600);
        assertEq(p(alice).xp, 1200);
    }

    function test_streamTiers_multiplyXp_andKeepHealthFull() public {
        focus(alice, 1000);
        int96[4] memory rates = [int96(3799e9), 3800e9, 19000e9, 38000e9];
        uint256[4] memory xp = [uint256(1000), 1200, 1400, 1700];
        for (uint256 i; i < 4; i++) {
            forwarder.setRate(alice, rates[i]);
            skip(1000);
            uint256 before = p(alice).xp;
            focus(alice, 1000);
            assertEq(p(alice).xp - before, xp[i]);
            assertEq(p(alice).health, 100);
        }
        assertEq(p(alice).totalDonated, uint256(3799e9 + 3800e9 + 19000e9 + 38000e9) * 1000);
    }

    // ── USDT shop: exactly what the live MiniPay app sends ───────────────────

    function test_usdt_pricesAndEffects() public {
        focus(alice, 600);
        skip(5 days);
        vm.startPrank(alice);
        pet.buyFoodWithUSDT();
        assertEq(p(alice).health, 70); // 100 - 50 + 20
        assertEq(usdt.balanceOf(treasury), 100_000);
        pet.buySuperFoodWithUSDT();
        assertEq(p(alice).health, 100);
        assertEq(usdt.balanceOf(treasury), 350_000);
        pet.buyEnergyDrinkWithUSDT();
        assertEq(usdt.balanceOf(treasury), 550_000);
        pet.buyShieldWithUSDT();
        assertEq(p(alice).shieldCount, 1);
        assertEq(usdt.balanceOf(treasury), 1_050_000);
        vm.stopPrank();
        assertEq(pet.totalVolumeUSDT(), 1_050_000);
    }

    function test_usdt_cosmeticsAtTheAppsPrices() public {
        vm.startPrank(alice);
        pet.buyCosmeticWithUSDT("sunglasses", 500_000);
        pet.buyCosmeticWithUSDT("crown", 5_000_000);
        vm.stopPrank();
        assertEq(usdt.balanceOf(treasury), 5_500_000);
        assertTrue(pet.ownedCosmetics(alice, "crown"));
        assertTrue(pet.isCosmeticEquipped(alice, "sunglasses"));
    }

    function test_usdt_discountAppliesThenExpires() public {
        vm.prank(owner);
        pet.setLaunchDiscount(3000, START + 1 days);
        vm.prank(alice);
        pet.buyFoodWithUSDT();
        assertEq(usdt.balanceOf(treasury), 70_000);
        skip(1 days);
        vm.prank(alice);
        pet.buyFoodWithUSDT();
        assertEq(usdt.balanceOf(treasury), 170_000);
    }

    // ── G$ shop (approve, then buy) ──────────────────────────────────────────

    function test_g_pricesSplitAndEffects() public {
        focus(alice, 600);
        skip(5 days);
        vm.startPrank(alice);
        pet.buyFood();
        assertEq(p(alice).health, 70);
        assertEq(gd.balanceOf(treasury), 9 ether);
        assertEq(gd.balanceOf(ubi), 1 ether);
        pet.buySuperFood();
        assertEq(p(alice).health, 100);
        pet.buyEnergyDrink();
        pet.buyShield();
        vm.stopPrank();
        assertEq(gd.balanceOf(alice), 10_000 ether - 165 ether);
        assertEq(gd.balanceOf(ubi), 16.5 ether);
        assertEq(pet.totalVolumeG$(), 165 ether);
        assertEq(pet.totalCommunityImpact(), 16.5 ether);
        assertEq(p(alice).totalDonated, 16.5 ether);
        assertEq(p(alice).shieldCount, 1);
        assertEq(p(alice).boostEndTime, block.timestamp + 1 days);
    }

    function test_g_cosmeticsAtTheOldAppsPrices() public {
        vm.startPrank(alice);
        pet.buyCosmetic("sunglasses", 50);
        pet.buyCosmetic("crown", 500);
        vm.stopPrank();
        assertEq(gd.balanceOf(alice), 10_000 ether - 550 ether);
        assertTrue(pet.ownedCosmetics(alice, "sunglasses"));
        assertTrue(pet.isCosmeticEquipped(alice, "crown"));
    }

    function test_g_buyingFirstHatchesPet() public {
        vm.prank(alice);
        pet.buyShield();
        assertGt(p(alice).birthTime, 0);
        assertEq(pet.totalUsers(), 1);
    }

    function test_g_withoutApprovalFails() public {
        gd.mint(bob, 100 ether);
        vm.prank(bob);
        vm.expectRevert();
        pet.buyFood();
        assertEq(p(bob).birthTime, 0);
    }

    // ── Cosmetics, names, deletion, migration ────────────────────────────────

    function test_toggleCosmetic() public {
        vm.startPrank(alice);
        pet.buyCosmeticWithUSDT("crown", 5_000_000);
        pet.toggleCosmetic("crown");
        assertFalse(pet.isCosmeticEquipped(alice, "crown"));
        vm.expectRevert(FocusPet.ItemNotOwned.selector);
        pet.toggleCosmetic("sunglasses");
        vm.stopPrank();
    }

    function test_names_areUniqueAndReleasedOnChange() public {
        focus(alice, 600);
        focus(bob, 600);
        vm.prank(alice);
        pet.setNames("ali", "Rex");
        vm.prank(bob);
        vm.expectRevert(FocusPet.UsernameTaken.selector);
        pet.setNames("ali", "Dino");
        vm.prank(alice);
        pet.setNames("ally", "Rex");
        vm.prank(bob);
        pet.setNames("ali", "Dino");
        assertEq(pet.usernameToAddress("ali"), bob);
    }

    function test_deleteUser_clearsEverything() public {
        vm.startPrank(alice);
        pet.buyCosmeticWithUSDT("crown", 5_000_000);
        pet.setNames("ali", "Rex");
        pet.deleteUser();
        vm.stopPrank();
        assertEq(p(alice).birthTime, 0);
        assertFalse(pet.ownedCosmetics(alice, "crown"));
        assertEq(pet.usernameToAddress("ali"), address(0));
        assertEq(pet.totalUsers(), 0);
    }

    function test_migratePet_movesEverything() public {
        vm.startPrank(alice);
        pet.focusSession(600);
        pet.buyCosmeticWithUSDT("crown", 5_000_000);
        pet.setNames("ali", "Rex");
        pet.migratePet(bob);
        vm.stopPrank();
        assertEq(p(bob).xp, 600);
        assertEq(p(bob).petName, "Rex");
        assertTrue(pet.isCosmeticEquipped(bob, "crown"));
        assertEq(pet.usernameToAddress("ali"), bob);
        assertEq(p(alice).birthTime, 0);
        assertEq(pet.totalUsers(), 1);
    }

    function test_migratePet_neverOverwrites() public {
        focus(alice, 600);
        focus(bob, 600);
        vm.prank(alice);
        vm.expectRevert(FocusPet.TargetAlreadyHasAPet.selector);
        pet.migratePet(bob);
    }

    function test_onlyOwnerCanAdminister() public {
        address impl = address(new FocusPet());
        vm.startPrank(alice);
        vm.expectRevert();
        pet.setTreasury(alice);
        vm.expectRevert();
        pet.setLaunchDiscount(1, 1);
        vm.expectRevert();
        pet.adminMigratePet(bob, alice);
        vm.expectRevert();
        pet.upgradeToAndCall(impl, "");
        vm.stopPrank();
    }
}
