// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {Test, console} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {FocusPet} from "../../contracts/FocusPet.sol";
import {Pet} from "../../contracts/PetRules.sol";
import {FocusPledges} from "../../contracts/FocusPledges.sol";
import {FocusForwarder} from "../../contracts/FocusForwarder.sol";
import {ERC2771Forwarder} from "@openzeppelin/contracts/metatx/ERC2771Forwarder.sol";
import {Signing} from "../helpers/Signing.sol";
import {readPet} from "../helpers/ReadPet.sol";

interface IGoodDollar is IERC20 {
    function transferAndCall(address to, uint256 amount, bytes calldata data) external returns (bool);
}

/// Upgrades the real FocusPet on a private copy of Celo and checks that players
/// keep everything and that real G$ works. Nothing is sent to the live network.
contract LiveUpgradeTest is Test, Signing {
    FocusPet constant LIVE = FocusPet(0x077AC6fAaE04B64b1CF8586F95D890491Bed04E7);
    IGoodDollar constant GD = IGoodDollar(0x62B8B11039FcfE5aB0C56E502b1C372A3d2a9c7A);
    IERC20 constant USDT = IERC20(0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e);
    address constant G_HOLDER = 0x25db74CF4E7BA120526fd87e159CF656d94bAE43;

    uint256 constant FEE_CURRENCY_GAS = 85_000;

    address buyer = makeAddr("focuspet fork buyer");

    function setUp() public {
        string memory rpc = vm.envOr("CELO_RPC_URL", string("https://forno.celo.org"));
        vm.createSelectFork(rpc);
        // Step back from the tip: not every public RPC server has the newest block yet.
        vm.createSelectFork(rpc, block.number - 30);
        vm.prank(G_HOLDER);
        GD.transfer(buyer, 2_000 ether);
    }

    function upgrade() internal {
        address impl = address(new FocusPet());
        vm.prank(LIVE.owner());
        LIVE.upgradeToAndCall(impl, "");
    }

    function snapshot(address[] memory players) internal view returns (bytes32) {
        bytes memory all = abi.encode(
            LIVE.owner(), LIVE.goodDollar(), LIVE.ubiPool(), LIVE.cfaForwarder(), LIVE.treasury(), LIVE.usdt()
        );
        all = abi.encode(
            all, LIVE.totalUsers(), LIVE.totalFocusSessions(), LIVE.totalGlobalFocusTime(), LIVE.totalVolumeG$(),
            LIVE.totalVolumeUSDT(), LIVE.totalCommunityImpact(), LIVE.discountBps(), LIVE.discountEndTime()
        );
        for (uint256 i; i < players.length; i++) {
            address a = players[i];
            Pet memory pet = readPet(LIVE, a);
            require(pet.birthTime > 0, "test player has no pet");
            all = abi.encode(
                all, pet, LIVE.usernameToAddress(pet.username), LIVE.ownedCosmetics(a, "crown"),
                LIVE.ownedCosmetics(a, "sunglasses"), LIVE.isCosmeticEquipped(a, "crown"),
                LIVE.isCosmeticEquipped(a, "sunglasses")
            );
        }
        return keccak256(all);
    }

    function test_upgradeKeepsEveryPlayersData() public {
        // Top of the public leaderboard. Set PLAYERS=0x..,0x.. to check others.
        address[] memory top = new address[](5);
        top[0] = 0xd3DA76809049947380eaFfc64C3Fd1b64F756dED;
        top[1] = 0x189c6Cd820F697Eb8767cD9672eD6D7F172585Ca;
        top[2] = 0xeA51561f8599E630eC55Dbc70DBAd0FE4BC56809;
        top[3] = 0x75C93bBd8eB7854adf2e4e2C96D4f0bd609DeD8B;
        top[4] = 0xdE2E44935C581Ad6E05e645113896B9AE6d6fb13;
        address[] memory players = vm.envOr("PLAYERS", ",", top);
        bytes32 before = snapshot(players);
        upgrade();
        assertEq(snapshot(players), before);
        console.log("players compared", players.length);

        // And they can carry on playing straight away.
        for (uint256 i; i < 5 && i < players.length; i++) {
            uint256 focused = readPet(LIVE, players[i]).totalFocusTime;
            vm.prank(players[i]);
            LIVE.focusSession(1500);
            assertEq(readPet(LIVE, players[i]).totalFocusTime, focused + 1500);
        }
    }

    function test_bugExistsLive_andIsFixedByTheUpgrade() public {
        uint256 snap = vm.snapshotState();
        vm.prank(buyer);
        LIVE.buyCosmetic("crown", 0);
        assertTrue(LIVE.ownedCosmetics(buyer, "crown"));
        vm.revertToState(snap);

        upgrade();
        vm.prank(buyer);
        vm.expectRevert(FocusPet.PriceTooLow.selector);
        LIVE.buyCosmetic("crown", 0);
    }

    function test_realG_oneStepPurchase() public {
        upgrade();
        uint256 treasury = GD.balanceOf(LIVE.treasury());
        uint256 ubi = GD.balanceOf(LIVE.ubiPool());
        uint256 held = GD.balanceOf(address(LIVE)); // some G$ was sent here by mistake in the past
        string[5] memory items = ["SHIELD", "FOOD", "ENERGY_DRINK", "sunglasses", "crown"];
        uint256 spent;
        for (uint256 i; i < items.length; i++) {
            uint256 price = LIVE.getItem(items[i]).gPrice;
            vm.prank(buyer);
            uint256 g = gasleft();
            GD.transferAndCall(address(LIVE), price, abi.encode(items[i], buyer));
            console.log(items[i], "gas (without 21k base):", g - gasleft());
            spent += price;
        }
        assertEq(GD.balanceOf(buyer), 2_000 ether - spent);
        assertEq(GD.balanceOf(LIVE.treasury()) - treasury, spent * 9 / 10);
        assertEq(GD.balanceOf(LIVE.ubiPool()) - ubi, spent / 10);
        assertEq(GD.balanceOf(address(LIVE)), held); // nothing gets stuck
    }

    function test_realG_failedPurchaseRefunds() public {
        upgrade();
        vm.prank(buyer);
        vm.expectRevert();
        GD.transferAndCall(address(LIVE), 1 ether, abi.encode("crown", buyer));
        assertEq(GD.balanceOf(buyer), 2_000 ether);
    }

    function test_realG_approveThenBuyStillWorks() public {
        upgrade();
        vm.startPrank(buyer);
        GD.approve(address(LIVE), 600 ether);
        LIVE.buyShield();
        LIVE.buyCosmetic("crown", 500);
        vm.stopPrank();
        assertEq(GD.balanceOf(buyer), 1_400 ether);
    }

    function test_realUsdt_miniPayPurchasesStillWork() public {
        upgrade();
        deal(address(USDT), buyer, 10e6);
        vm.startPrank(buyer);
        USDT.approve(address(LIVE), 10e6);
        LIVE.buyFoodWithUSDT();
        LIVE.buyShieldWithUSDT();
        LIVE.buyCosmeticWithUSDT("crown", 5_000_000);
        vm.stopPrank();
        assertEq(USDT.balanceOf(buyer), 10e6 - 5_600_000);
    }

    // ── The live MiniPay app keeps working: its exact calls and gas limits ───

    // What is left of the app's fixed limit after the base cost, call data and
    // the extra Celo charges for paying the fee in USDT. On the calls with a
    // lower limit, MiniPay raises the limit itself when it adds that charge.
    function left(uint256 limit) internal pure returns (uint256) {
        return limit - 23_000 - (limit >= 600_000 ? FEE_CURRENCY_GAS : 0);
    }

    function test_liveApp_newPlayerJourneyFitsItsGasLimits() public {
        upgrade();
        deal(address(USDT), buyer, 10e6);
        address other = makeAddr("focuspet fork other");
        vm.startPrank(buyer);
        LIVE.focusSession{gas: left(600_000)}(1); // "Get pet"
        LIVE.setNames{gas: left(200_000)}("Fork_Player_1", "Rex the Second");
        LIVE.setNames{gas: left(200_000)}("Fork_Player_2", "Rex the Third");
        USDT.approve(address(LIVE), 10e6);
        LIVE.buyFoodWithUSDT{gas: left(600_000)}();
        LIVE.buySuperFoodWithUSDT{gas: left(600_000)}();
        LIVE.buyEnergyDrinkWithUSDT{gas: left(600_000)}();
        LIVE.buyShieldWithUSDT{gas: left(600_000)}();
        LIVE.buyCosmeticWithUSDT{gas: left(600_000)}("sunglasses", 500_000);
        LIVE.buyCosmeticWithUSDT{gas: left(600_000)}("crown", 5_000_000);
        LIVE.toggleCosmetic{gas: left(100_000)}("crown");
        skip(1 days);
        LIVE.focusSession{gas: left(600_000)}(7200);
        LIVE.migratePet(other);
        vm.stopPrank();
        vm.prank(other);
        LIVE.deleteUser{gas: left(200_000)}();
        assertEq(readPet(LIVE, other).birthTime, 0);
    }

    function test_realG_pledgeFromStartToRefund() public {
        upgrade();
        FocusPledges pl = new FocusPledges(address(GD), address(LIVE), LIVE.ubiPool(), address(0));
        vm.prank(LIVE.owner());
        LIVE.setPledges(address(pl));
        vm.startPrank(buyer);
        GD.transferAndCall(address(pl), 1_000 ether, abi.encode(uint256(4), uint256(5), uint256(600)));
        for (uint256 i; i < 3; i++) {
            LIVE.focusSession(600);
            skip(1 days);
        }
        vm.stopPrank();
        skip(4 days);
        vm.expectEmit(address(pl));
        emit FocusPledges.Donated(250 ether); // the pool's balance also grows from streams
        pl.settle(buyer);
        assertEq(GD.balanceOf(buyer), 1_750 ether);
        assertEq(GD.balanceOf(address(pl)), 0);
    }

    function test_realG_giftAndRecovery() public {
        upgrade();
        address friend = makeAddr("focuspet fork friend");
        vm.prank(friend);
        LIVE.hatch("Fork_Friend", "Rex", address(0));
        vm.prank(buyer);
        GD.transferAndCall(address(LIVE), 100 ether, abi.encode("SHIELD", friend));
        assertEq(readPet(LIVE, friend).shieldCount, 1);
        uint256 stuck = GD.balanceOf(address(LIVE));
        address owner = LIVE.owner();
        uint256 before = GD.balanceOf(owner);
        vm.prank(owner);
        LIVE.rescueToken(GD, owner, stuck);
        assertEq(GD.balanceOf(owner) - before, stuck);
    }

    /// A player with no CELO signs twice; the server pays for everything.
    function test_realG_gaslessPurchaseAndPledge() public {
        upgrade();
        FocusForwarder fwd = new FocusForwarder(address(GD), address(LIVE));
        FocusPledges pl = new FocusPledges(address(GD), address(LIVE), LIVE.ubiPool(), address(fwd));
        vm.startPrank(LIVE.owner());
        LIVE.setTrustedForwarder(address(fwd));
        LIVE.setPledges(address(pl));
        vm.stopPrank();
        (address player, uint256 key) = makeAddrAndKey("focuspet fork gasless");
        vm.prank(buyer);
        GD.transfer(player, 200 ether);
        uint256 end = block.timestamp + 5 minutes;

        ERC2771Forwarder.ForwardRequestData memory r = signRequest(
            fwd, key, player, address(LIVE), abi.encodeCall(LIVE.hatch, ("Fork_Gasless", "Rex", address(0))), 700_000
        );
        uint256 g = gasleft();
        fwd.execute(r);
        console.log("gasless hatch gas:", g - gasleft());

        r = signRequest(fwd, key, player, address(LIVE), abi.encodeCall(LIVE.focusSession, (1500)), 700_000);
        g = gasleft();
        fwd.execute(r);
        console.log("gasless session gas:", g - gasleft());

        r = signRequest(fwd, key, player, address(LIVE), abi.encodeCall(LIVE.buyWithG, ("SHIELD", player, 100 ether)), 900_000);
        FocusForwarder.Permit memory pm = signPermit(address(GD), key, address(LIVE), 100 ether, end);
        g = gasleft();
        fwd.permitAndExecute(r, pm);
        console.log("gasless purchase gas:", g - gasleft());
        assertEq(readPet(LIVE, player).shieldCount, 1);

        r = signRequest(fwd, key, player, address(pl), abi.encodeCall(pl.start, (100 ether, 3, 5, 600)), 900_000);
        pm = signPermit(address(GD), key, address(pl), 100 ether, end);
        fwd.permitAndExecute(r, pm);
        assertEq(GD.balanceOf(player), 0);
        assertEq(GD.balanceOf(address(pl)), 100 ether);
        assertEq(player.balance, 0);
        assertEq(GD.allowance(player, address(LIVE)), 0);
    }

    /// The app's real flow: one wallet signature to start, one per purchase.
    function test_realG_deviceKeyJourney() public {
        upgrade();
        FocusForwarder fwd = new FocusForwarder(address(GD), address(LIVE));
        vm.prank(LIVE.owner());
        LIVE.setTrustedForwarder(address(fwd));
        (address player, uint256 wallet) = makeAddrAndKey("focuspet fork device");
        (address key, uint256 device) = makeAddrAndKey("focuspet fork device key");
        vm.prank(buyer);
        GD.transfer(player, 50 ether);

        uint256 g = gasleft();
        fwd.approveKeyAndAct(
            signKeyApproval(fwd, wallet, player, key, uint48(block.timestamp + 30 days)),
            signKeyAction(fwd, device, player, 0, abi.encodeCall(LIVE.hatch, ("Fork_Device", "Rex", address(0))))
        );
        console.log("start (key + hatch) gas:", g - gasleft());
        FocusForwarder.KeyAction memory a = signKeyAction(fwd, device, player, 1, abi.encodeCall(LIVE.focusSession, (1500)));
        g = gasleft();
        fwd.act(a);
        console.log("session gas:", g - gasleft());
        a = signKeyAction(fwd, device, player, 2, abi.encodeCall(LIVE.buyWithG, ("sunglasses", player, 50 ether)));
        FocusForwarder.Permit memory pm = signPermit(address(GD), wallet, address(LIVE), 50 ether, block.timestamp + 5 minutes);
        g = gasleft();
        fwd.buyWithPermit(a, pm);
        console.log("purchase gas:", g - gasleft());
        assertTrue(LIVE.ownedCosmetics(player, "sunglasses"));
        assertEq(GD.balanceOf(player), 0);
        assertEq(readPet(LIVE, player).totalFocusTime, 1500);
    }
}
