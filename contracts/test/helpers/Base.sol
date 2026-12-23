// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {Test} from "forge-std/Test.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
import {FocusPet} from "../../contracts/FocusPet.sol";
import {Pet} from "../../contracts/PetRules.sol";
import {readPet} from "./ReadPet.sol";
import {MockGoodDollar, MockUsdt, MockForwarder} from "./Mocks.sol";

abstract contract Base is Test {
    FocusPet.Needs internal NONE; // an item anyone may wear

    uint256 constant START = 1_800_000_000; // a fixed time, 08:00 UTC

    FocusPet pet;
    MockGoodDollar gd;
    MockUsdt usdt;
    MockForwarder forwarder;

    address owner = makeAddr("owner");
    address ubi = makeAddr("ubi");
    address treasury = makeAddr("treasury");
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");

    function setUp() public virtual {
        vm.warp(START);
        gd = new MockGoodDollar();
        usdt = new MockUsdt();
        forwarder = new MockForwarder();

        vm.startPrank(owner);
        bytes memory init = abi.encodeCall(FocusPet.initialize, (address(gd), ubi, address(forwarder)));
        pet = FocusPet(address(new ERC1967Proxy(address(new FocusPet()), init)));
        pet.setTreasury(treasury);
        pet.setUsdt(address(usdt));
        vm.stopPrank();

        gd.mint(alice, 10_000 ether);
        usdt.mint(alice, 100e6);
        vm.startPrank(alice);
        gd.approve(address(pet), type(uint256).max);
        usdt.approve(address(pet), type(uint256).max);
        vm.stopPrank();
    }

    function focus(address who, uint256 duration) internal {
        vm.prank(who);
        pet.focusSession(duration);
    }

    function p(address who) internal view returns (Pet memory) {
        return readPet(pet, who);
    }
}
