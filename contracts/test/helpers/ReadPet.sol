// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {FocusPet} from "../../contracts/FocusPet.sol";
import {Pet} from "../../contracts/PetRules.sol";

/// Reads pets(address), the getter the app uses, back into the Pet struct.
function readPet(FocusPet pet, address who) view returns (Pet memory) {
    (bool ok, bytes memory data) = address(pet).staticcall(abi.encodeWithSignature("pets(address)", who));
    require(ok, "pets() failed");
    return abi.decode(abi.encodePacked(uint256(32), data), (Pet));
}
