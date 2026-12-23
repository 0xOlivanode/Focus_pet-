// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {Base} from "./helpers/Base.sol";
import {Signing} from "./helpers/Signing.sol";
import {IERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Permit.sol";
import {ERC2771Forwarder} from "@openzeppelin/contracts/metatx/ERC2771Forwarder.sol";
import {FocusPet} from "../contracts/FocusPet.sol";
import {FocusForwarder} from "../contracts/FocusForwarder.sol";

contract SmartWallet {
    address immutable signer;
    constructor(address s) { signer = s; }
    function isValidSignature(bytes32 hash, bytes calldata sig) external view returns (bytes4) {
        (bytes32 r, bytes32 s, uint8 v) = (bytes32(sig[:32]), bytes32(sig[32:64]), uint8(sig[64]));
        return ecrecover(hash, v, r, s) == signer ? bytes4(0x1626ba7e) : bytes4(0);
    }
}

contract DeviceKeysTest is Base, Signing {
    FocusForwarder fwd;
    address server = makeAddr("server");
    address dave;
    uint256 wallet;
    address key;
    uint256 device;
    uint256 nonce;

    function setUp() public override {
        super.setUp();
        (dave, wallet) = makeAddrAndKey("dave");
        (key, device) = makeAddrAndKey("dave's phone");
        fwd = new FocusForwarder(address(gd), address(pet));
        vm.prank(owner);
        pet.setTrustedForwarder(address(fwd));
        gd.mint(dave, 1_000 ether);
        vm.startPrank(server);
    }

    function approval() internal view returns (FocusForwarder.KeyApproval memory) {
        return signKeyApproval(fwd, wallet, dave, key, uint48(block.timestamp + 30 days));
    }

    function action(bytes memory data) internal view returns (FocusForwarder.KeyAction memory) {
        return signKeyAction(fwd, device, dave, nonce, data);
    }

    function act(bytes memory data) internal {
        fwd.act(action(data));
        nonce++;
    }

    function startPlaying() internal {
        fwd.approveKeyAndAct(approval(), action(abi.encodeCall(pet.hatch, ("Dave_1", "Rex", address(0)))));
        nonce++;
    }

    function refused(bytes memory data, bytes4 err) internal {
        FocusForwarder.KeyAction memory a = action(data);
        vm.expectRevert(err);
        fwd.act(a);
    }

    function test_oneSignatureThenEverythingIsFreeAndSilent() public {
        startPlaying();
        assertEq(p(dave).petName, "Rex");
        act(abi.encodeCall(pet.focusSession, (1500)));
        act(abi.encodeCall(pet.setNames, ("Dave_2", "Max")));
        assertEq(p(dave).totalFocusTime, 1500);
        assertEq(p(dave).username, "Dave_2");
        assertEq(dave.balance, 0);
        assertEq(p(key).birthTime, 0);
        assertEq(p(server).birthTime, 0);
    }

    function test_walletWithoutSigning_approvesWithOneTransaction() public {
        vm.stopPrank();
        vm.prank(bob);
        fwd.approveKey(key, uint48(block.timestamp + 30 days), abi.encodeCall(pet.hatch, ("Bob_1", "Rex", address(0))));
        assertEq(p(bob).username, "Bob_1");
        FocusForwarder.KeyAction memory a = signKeyAction(fwd, device, bob, 0, abi.encodeCall(pet.focusSession, (600)));
        vm.prank(server);
        fwd.act(a);
        assertEq(p(bob).totalFocusTime, 600);
    }

    function test_aKeyCanNeverSpendDeleteOrMove() public {
        startPlaying();
        vm.stopPrank();
        vm.prank(dave);
        gd.approve(address(pet), type(uint256).max); // even with an old, open approval
        vm.startPrank(server);
        bytes4 no = FocusForwarder.ActionNotAllowed.selector;
        refused(abi.encodeCall(pet.buyWithG, ("FOOD", dave, 10 ether)), no);
        refused(abi.encodeCall(pet.buyFood, ()), no);
        refused(abi.encodeCall(pet.buyCosmetic, ("crown", 500)), no);
        refused(abi.encodeCall(pet.buyFoodWithUSDT, ()), no);
        refused(abi.encodeCall(pet.deleteUser, ()), no);
        refused(abi.encodeCall(pet.migratePet, (bob)), no);
        refused(abi.encodeCall(pet.setTreasury, (bob)), no);
        refused(abi.encodeCall(fwd.approveKey, (bob, uint48(block.timestamp + 1 days), "")), no);
        refused("", no);
        refused(hex"aabbcc", no);
        assertEq(gd.balanceOf(dave), 1_000 ether);
    }

    function test_purchaseNeedsAFreshWalletSignature() public {
        startPlaying();
        FocusForwarder.Permit memory pm = signPermit(address(gd), wallet, address(pet), 100 ether, block.timestamp + 5 minutes);
        FocusForwarder.KeyAction memory a = action(abi.encodeCall(pet.buyWithG, ("SHIELD", dave, 100 ether)));
        fwd.buyWithPermit(a, pm);
        nonce++;
        assertEq(p(dave).shieldCount, 1);
        assertEq(gd.balanceOf(dave), 900 ether);
        assertEq(gd.allowance(dave, address(pet)), 0);

        a = action(abi.encodeCall(pet.buyWithG, ("SHIELD", dave, 100 ether)));
        vm.expectRevert(); // the same approval again
        fwd.buyWithPermit(a, pm);
        assertEq(gd.balanceOf(dave), 900 ether);
    }

    function test_aStolenKeyCannotRedirectOrInflateAPurchase() public {
        startPlaying();
        vm.stopPrank();
        focus(bob, 1);
        FocusForwarder.Permit memory pm = signPermit(address(gd), wallet, address(pet), 100 ether, block.timestamp + 5 minutes);
        bytes4 no = FocusForwarder.ActionNotAllowed.selector;
        FocusForwarder.KeyAction memory a = action(abi.encodeCall(pet.buyWithG, ("SHIELD", bob, 100 ether)));
        vm.expectRevert(no);
        fwd.buyWithPermit(a, pm);
        a = action(abi.encodeCall(pet.buyWithG, ("SHIELD", dave, 200 ether)));
        vm.expectRevert(no);
        fwd.buyWithPermit(a, pm);
        a = action(abi.encodeCall(pet.focusSession, (600)));
        vm.expectRevert(no);
        fwd.buyWithPermit(a, pm);
    }

    function test_keysExpire_andHaveAMaximumLife() public {
        uint48 end = uint48(block.timestamp + 30 days);
        startPlaying();
        assertEq(fwd.keyValidUntil(dave, key), end);
        vm.warp(end + 1);
        refused(abi.encodeCall(pet.focusSession, (600)), FocusForwarder.KeyNotActive.selector);
        FocusForwarder.KeyApproval memory k = signKeyApproval(fwd, wallet, dave, key, uint48(block.timestamp + 91 days));
        vm.expectRevert(FocusForwarder.InvalidExpiry.selector);
        fwd.approveKeyWithSignature(k);
        k = signKeyApproval(fwd, wallet, dave, key, uint48(block.timestamp));
        vm.expectRevert(FocusForwarder.InvalidExpiry.selector);
        fwd.approveKeyWithSignature(k);
        fwd.approveKeyWithSignature(approval());
        act(abi.encodeCall(pet.focusSession, (600)));
    }

    function test_revokingStopsEveryKey_andOldApprovalsStayDead() public {
        startPlaying();
        (address key2, uint256 device2) = makeAddrAndKey("dave's laptop");
        FocusForwarder.KeyApproval memory first = signKeyApproval(fwd, wallet, dave, key2, uint48(block.timestamp + 30 days));
        fwd.approveKeyWithSignature(first);
        act(abi.encodeCall(fwd.revokeKeys, ()));
        refused(abi.encodeCall(pet.focusSession, (600)), FocusForwarder.KeyNotActive.selector);
        FocusForwarder.KeyAction memory a = signKeyAction(fwd, device2, dave, 0, abi.encodeCall(pet.focusSession, (600)));
        vm.expectRevert(FocusForwarder.KeyNotActive.selector);
        fwd.act(a);
        vm.expectRevert(FocusForwarder.InvalidSignature.selector);
        fwd.approveKeyWithSignature(first);

        fwd.approveKeyWithSignature(approval());
        act(abi.encodeCall(pet.focusSession, (600)));
        vm.stopPrank();
        vm.prank(dave);
        fwd.revokeKeys();
        assertEq(fwd.keyValidUntil(dave, key), 0);
    }

    function test_actionsWorkOnce_inTime_unchanged_andOnlyForTheirPlayer() public {
        startPlaying();
        FocusForwarder.KeyAction memory a = action(abi.encodeCall(pet.focusSession, (600)));
        fwd.act(a);
        nonce++;
        bytes4 bad = FocusForwarder.InvalidSignature.selector;
        vm.expectRevert(bad);
        fwd.act(a); // replay

        a = action(abi.encodeCall(pet.focusSession, (600)));
        a.data = abi.encodeCall(pet.focusSession, (7200));
        vm.expectRevert(bad);
        fwd.act(a);

        a = action(abi.encodeCall(pet.focusSession, (600)));
        a.player = alice;
        vm.expectRevert(FocusForwarder.KeyNotActive.selector);
        fwd.act(a);

        a = action(abi.encodeCall(pet.focusSession, (600)));
        skip(5 minutes + 1);
        vm.expectRevert(FocusForwarder.Expired.selector);
        fwd.act(a);
    }

    function test_nobodyElseCanApproveAKeyForYou() public {
        FocusForwarder.KeyApproval memory k = signKeyApproval(fwd, device, dave, key, uint48(block.timestamp + 30 days));
        vm.expectRevert(FocusForwarder.InvalidSignature.selector);
        fwd.approveKeyWithSignature(k);
        k = approval();
        k.key = bob;
        vm.expectRevert(FocusForwarder.InvalidSignature.selector);
        fwd.approveKeyWithSignature(k);
        k = signKeyApproval(fwd, wallet, dave, dave, uint48(block.timestamp + 30 days));
        vm.expectRevert(FocusForwarder.InvalidKey.selector);
        fwd.approveKeyWithSignature(k);
    }

    function test_aFailedActionShowsItsReason_andCanBeSentAgain() public {
        startPlaying();
        act(abi.encodeCall(pet.focusSession, (7200)));
        FocusForwarder.KeyAction memory a = action(abi.encodeCall(pet.focusSession, (7200)));
        fwd.act(a);
        nonce++;
        a = action(abi.encodeCall(pet.focusSession, (60)));
        vm.expectRevert(FocusPet.SessionOverlapsAnother.selector);
        fwd.act(a);
        skip(60);
        fwd.act(a);
    }

    function test_smartAndUpgradedWallets() public {
        SmartWallet sw = new SmartWallet(dave);
        fwd.approveKeyWithSignature(signKeyApproval(fwd, wallet, address(sw), key, uint48(block.timestamp + 30 days)));
        assertGt(fwd.keyValidUntil(address(sw), key), 0);
        FocusForwarder.KeyApproval memory k = signKeyApproval(fwd, device, address(sw), key, uint48(block.timestamp + 30 days));
        vm.expectRevert(FocusForwarder.InvalidSignature.selector);
        fwd.approveKeyWithSignature(k);

        // An EIP-7702 wallet has code, but still signs normally.
        vm.etch(dave, abi.encodePacked(hex"ef0100", address(gd)));
        fwd.approveKeyWithSignature(approval());
        assertGt(fwd.keyValidUntil(dave, key), 0);
    }

    function test_onlyTheRealContracts() public {
        vm.expectRevert(FocusForwarder.InvalidAddress.selector);
        new FocusForwarder(address(gd), bob);
        vm.expectRevert(FocusForwarder.InvalidAddress.selector);
        new FocusForwarder(bob, address(pet));
    }

    // ── Found in review ───────────────────────────────────────────────────────

    function test_nothingIsSavedForTheWrongPetWhileGaslessIsOff() public {
        startPlaying();
        vm.stopPrank();
        vm.prank(owner);
        pet.setTrustedForwarder(address(0));
        bytes memory data = abi.encodeCall(pet.focusSession, (1500));
        FocusForwarder.KeyAction memory a = action(data);
        vm.expectRevert(abi.encodeWithSelector(ERC2771Forwarder.ERC2771UntrustfulTarget.selector, address(pet), address(fwd)));
        fwd.act(a);
        assertEq(p(address(fwd)).birthTime, 0);

        // The same signature works once it is back on.
        vm.prank(owner);
        pet.setTrustedForwarder(address(fwd));
        fwd.act(a);
        assertEq(p(dave).totalFocusTime, 1500);
    }

    function test_revokingAlsoCancelsAnApprovalNotSentYet() public {
        FocusForwarder.KeyApproval memory held = approval();
        vm.stopPrank();
        vm.prank(dave);
        fwd.revokeKeys();
        vm.expectRevert(FocusForwarder.InvalidSignature.selector);
        fwd.approveKeyWithSignature(held);
    }

    function test_startingStillWorksWhenAStrangerSendsTheApprovalFirst() public {
        FocusForwarder.KeyApproval memory a = approval();
        FocusForwarder.KeyAction memory h = action(abi.encodeCall(pet.hatch, ("Dave_1", "Rex", address(0))));
        fwd.approveKeyWithSignature(a);
        fwd.approveKeyAndAct(a, h);
        assertEq(p(dave).petName, "Rex");
    }
}
