// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {Base} from "./helpers/Base.sol";
import {Signing} from "./helpers/Signing.sol";
import {ERC2771Forwarder} from "@openzeppelin/contracts/metatx/ERC2771Forwarder.sol";
import {OwnableUpgradeable} from "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import {FocusPet} from "../contracts/FocusPet.sol";
import {FocusPledges} from "../contracts/FocusPledges.sol";
import {FocusForwarder} from "../contracts/FocusForwarder.sol";

contract GaslessTest is Base, Signing {
    FocusForwarder fwd;
    FocusPledges pl;
    address server = makeAddr("server");
    address dave;
    uint256 daveKey;
    uint256 ownerKey;

    function setUp() public override {
        super.setUp();
        (dave, daveKey) = makeAddrAndKey("dave");
        (, ownerKey) = makeAddrAndKey("owner");
        fwd = new FocusForwarder(address(gd), address(pet));
        pl = new FocusPledges(address(gd), address(pet), ubi, address(fwd));
        vm.startPrank(owner);
        pet.setTrustedForwarder(address(fwd));
        pet.setPledges(address(pl));
        vm.stopPrank();
        gd.mint(dave, 1_000 ether);
    }

    function sign(bytes memory data) internal view returns (ERC2771Forwarder.ForwardRequestData memory) {
        return signRequest(fwd, daveKey, dave, address(pet), data, 1_000_000);
    }

    function send(bytes memory data) internal {
        ERC2771Forwarder.ForwardRequestData memory r = sign(data);
        vm.prank(server);
        fwd.execute(r);
    }

    function test_wholeGameWithoutAnyCelo() public {
        send(abi.encodeCall(pet.hatch, ("Dave_1", "Rex", address(0))));
        assertEq(p(dave).petName, "Rex");
        send(abi.encodeCall(pet.setNames, ("Dave_2", "Max")));
        assertEq(pet.usernameToAddress("dave_2"), dave);
        send(abi.encodeCall(pet.focusSession, (1500)));
        assertEq(p(dave).totalFocusTime, 1500);
        vm.prank(dave);
        gd.approve(address(pet), 1_000 ether);
        send(abi.encodeCall(pet.buyFood, ()));
        send(abi.encodeCall(pet.buyCosmetic, ("sunglasses", 50)));
        send(abi.encodeCall(pet.toggleCosmetic, ("sunglasses")));
        assertFalse(pet.isCosmeticEquipped(dave, "sunglasses"));
        send(abi.encodeCall(pet.buyWithG, ("SHIELD", dave, 100 ether)));
        assertEq(gd.balanceOf(dave), 840 ether);
        assertEq(p(dave).shieldCount, 1);
        send(abi.encodeCall(pet.migratePet, (bob)));
        assertEq(p(bob).petName, "Max");
        assertEq(p(server).birthTime, 0);
        assertEq(p(address(fwd)).birthTime, 0);
    }

    function test_buyWithTwoSignaturesAndNoApproval() public {
        ERC2771Forwarder.ForwardRequestData memory r = sign(abi.encodeCall(pet.buyWithG, ("SHIELD", dave, 100 ether)));
        uint256 end = block.timestamp + 5 minutes;
        FocusForwarder.Permit memory pm = signPermit(address(gd), daveKey, address(pet), 100 ether, end);
        uint256 snap = vm.snapshotState();
        vm.prank(server);
        fwd.permitAndExecute(r, pm);
        assertEq(gd.balanceOf(dave), 900 ether);
        assertEq(gd.allowance(dave, address(pet)), 0);
        assertEq(p(dave).shieldCount, 1);

        // Someone using up the approval first doesn't stop the purchase.
        vm.revertToState(snap);
        gd.permit(dave, address(pet), 100 ether, end, pm.v, pm.r, pm.s);
        vm.prank(server);
        fwd.permitAndExecute(r, pm);
        assertEq(p(dave).shieldCount, 1);
    }

    function test_gaslessPledge() public {
        bytes memory data = abi.encodeCall(pl.start, (100 ether, 3, 5, 600));
        ERC2771Forwarder.ForwardRequestData memory r = signRequest(fwd, daveKey, dave, address(pl), data, 500_000);
        uint256 end = block.timestamp + 5 minutes;
        FocusForwarder.Permit memory pm = signPermit(address(gd), daveKey, address(pl), 100 ether, end);
        vm.prank(server);
        fwd.permitAndExecute(r, pm);
        (uint128 amount,,,,) = pl.pledges(dave);
        assertEq(amount, 100 ether);
        assertEq(gd.balanceOf(dave), 900 ether);
    }

    function test_aSignatureWorksOnce_onlyInTime_andOnlyUnchanged() public {
        ERC2771Forwarder.ForwardRequestData memory r = sign(abi.encodeCall(pet.focusSession, (600)));
        fwd.execute(r);
        vm.expectRevert();
        fwd.execute(r); // replay

        r = sign(abi.encodeCall(pet.focusSession, (600)));
        r.data = abi.encodeCall(pet.deleteUser, ());
        vm.expectRevert();
        fwd.execute(r); // changed action

        r = sign(abi.encodeCall(pet.focusSession, (600)));
        r.from = alice;
        vm.expectRevert();
        fwd.execute(r); // someone else's name

        r = sign(abi.encodeCall(pet.focusSession, (600)));
        skip(5 minutes + 1);
        vm.expectRevert(abi.encodeWithSelector(ERC2771Forwarder.ERC2771ForwarderExpiredRequest.selector, r.deadline));
        fwd.execute(r);
        assertEq(p(dave).totalFocusTime, 600);
    }

    function test_addingAnAddressToACallDoesNothingWithoutTheForwarder() public {
        focus(alice, 600);
        vm.prank(bob);
        (bool ok,) = address(pet).call(abi.encodePacked(abi.encodeCall(pet.deleteUser, ()), alice));
        assertFalse(ok); // bob has no pet
        assertGt(p(alice).birthTime, 0);

        vm.prank(bob);
        (ok,) = address(pet).call(abi.encodePacked(abi.encodeCall(pet.buyFood, ()), alice));
        assertFalse(ok); // charged to bob, who has nothing
        assertEq(gd.balanceOf(alice), 10_000 ether);
    }

    function test_nothingButPlayerActionsCanBeSigned() public {
        send(abi.encodeCall(pet.hatch, ("", "Rex", address(0))));

        // Even the owner's own signature can't reach an owner function.
        bytes[] memory calls = new bytes[](5);
        calls[0] = abi.encodeCall(pet.setTreasury, (server));
        calls[1] = abi.encodeCall(pet.transferOwnership, (server));
        calls[2] = abi.encodeWithSelector(pet.upgradeToAndCall.selector, server, "");
        calls[3] = abi.encodeCall(pet.rescueToken, (gd, server, 1));
        calls[4] = abi.encodeCall(pet.setTrustedForwarder, (server));
        for (uint256 i; i < calls.length; i++) {
            ERC2771Forwarder.ForwardRequestData memory o =
                signRequest(fwd, ownerKey, owner, address(pet), calls[i], 1_000_000);
            vm.expectRevert();
            fwd.execute(o);
            vm.prank(address(fwd));
            (bool ok, bytes memory err) = address(pet).call(abi.encodePacked(calls[i], owner));
            assertFalse(ok);
            assertEq(err, abi.encodeWithSelector(OwnableUpgradeable.OwnableUnauthorizedAccount.selector, address(fwd)));
        }
        expectFail(abi.encodeCall(pet.onTokenTransfer, (dave, 100 ether, abi.encode("SHIELD", dave))));
        expectFail(abi.encodeCall(pet.awardPledgeXp, (dave, 1e18)));
        assertEq(pet.owner(), owner);
        assertEq(pet.treasury(), treasury);
    }

    function expectFail(bytes memory data) internal {
        ERC2771Forwarder.ForwardRequestData memory r = sign(data);
        vm.expectRevert();
        fwd.execute(r);
    }

    function test_theForwarderCannotTouchOtherContracts() public {
        vm.prank(dave);
        gd.approve(address(fwd), 100 ether);
        bytes memory data = abi.encodeCall(gd.transferFrom, (dave, server, 100 ether));
        ERC2771Forwarder.ForwardRequestData memory r = signRequest(fwd, daveKey, dave, address(gd), data, 500_000);
        vm.expectRevert(abi.encodeWithSelector(ERC2771Forwarder.ERC2771UntrustfulTarget.selector, address(gd), address(fwd)));
        fwd.execute(r);
    }

    function test_aSeenRequestCannotBeWasted() public {
        ERC2771Forwarder.ForwardRequestData[] memory batch = new ERC2771Forwarder.ForwardRequestData[](1);
        batch[0] = sign(abi.encodeCall(pet.buyWithG, ("SHIELD", dave, 100 ether))); // fails: nothing approved
        vm.expectRevert(FocusForwarder.BatchesAreOff.selector);
        fwd.executeBatch(batch, payable(bob));
        vm.expectRevert(FocusForwarder.BatchesAreOff.selector);
        fwd.executeBatch(batch, payable(address(0)));
        vm.expectRevert();
        fwd.execute(batch[0]);
        assertEq(fwd.nonces(dave), 0);
    }

    function test_offByDefault_andCanBeSwitchedOff() public {
        FocusPet fresh = new FocusPet();
        assertFalse(fresh.isTrustedForwarder(address(0)));
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(OwnableUpgradeable.OwnableUnauthorizedAccount.selector, bob));
        pet.setTrustedForwarder(bob);

        vm.prank(owner);
        pet.setTrustedForwarder(address(0));
        expectFail(abi.encodeCall(pet.focusSession, (600)));
        vm.prank(dave);
        pet.focusSession(600); // normal use is unaffected
        assertEq(p(dave).totalFocusTime, 600);
    }
}
