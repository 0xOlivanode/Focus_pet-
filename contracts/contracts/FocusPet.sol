// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import "@openzeppelin/contracts-upgradeable/access/Ownable2StepUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "./PetRules.sol";

interface ICFAv1Forwarder {
    function getFlowInfo(address token, address sender, address receiver) external view returns (uint256 lastUpdated, int96 flowrate, uint256 deposit, uint256 owedDeposit);
}

interface IFocusPledges {
    function pledges(address player) external view returns (uint128 amount, uint32 startDay, uint32 endDay, uint32 dailySeconds, uint32 target);
}

// The base contracts keep their data in their own namespaced storage (ERC-7201),
// so adding them does not move any FocusPet storage slot.
contract FocusPet is Initializable, Ownable2StepUpgradeable, UUPSUpgradeable, ReentrancyGuardUpgradeable {
    using SafeERC20 for IERC20;

    // Something the shop sells. A price of 0 means "not sold in that currency".
    struct Item {
        uint128 gPrice;      // 18 decimals
        uint64 usdtPrice;    // 6 decimals
        uint32 maxSupply;    // cosmetics only; 0 = unlimited
        uint32 sold;         // counted only when maxSupply is set
        uint40 endsAt;       // last moment it can be bought; 0 = no end
        uint32 needsStreak;  // longest streak the owner of the pet must have reached
        bool isCosmetic;
        bool exists;
        uint64 needsXp;      // XP the pet must have reached (the app's levels are XP)
        uint32 needsFocus;   // seconds of focus the pet must have in total
    }

    // What a pet must have done before it can wear a cosmetic. 0 = no condition.
    struct Needs {
        uint32 streak;
        uint64 xp;
        uint32 focus;
    }

    // What an item added after launch does. Power-ups use the first three when
    // bought; the last is what a spirit lends the pet that wears it.
    struct Power {
        uint16 boostHours;  // 2x XP
        uint16 calmDays;    // health doesn't drop
        uint8 shields;
        uint8 xpPercent;    // extra XP while worn (cosmetics only)
    }

    mapping(address => Pet) public pets;

    IERC20 public goodDollar;
    address public ubiPool;

    uint256 public constant MAX_HEALTH = 100;
    uint256 public constant DECAY_RATE_PER_DAY = 10;
    uint256 public constant FEE_PERCENTAGE = 10;

    // Item keys: the hash of the name used in events and purchases.
    bytes32 private constant FOOD          = keccak256("FOOD");
    bytes32 private constant SUPER_FOOD    = keccak256("SUPER_FOOD");
    bytes32 private constant ENERGY_DRINK  = keccak256("ENERGY_DRINK");
    bytes32 private constant SHIELD        = keccak256("SHIELD");
    bytes32 private constant REVIVE        = keccak256("REVIVE");
    bytes32 private constant STREAK_REPAIR = keccak256("STREAK_REPAIR");
    bytes32 private constant SUNGLASSES    = keccak256("sunglasses");
    bytes32 private constant CROWN         = keccak256("crown");

    // Focus sessions. The app offers 30 seconds to 2 hours.
    uint256 private constant MIN_SESSION = 30 seconds;
    uint256 private constant MAX_SESSION = 2 hours;
    // How long ago a session may have been focused, so one that failed to save
    // can still be recorded after the next one is done.
    uint256 private constant SESSION_BACKLOG = 4 hours;

    // Streaks and referrals
    uint256 private constant REPAIR_WINDOW = 3 days;     // time to buy a lost streak back
    uint256 private constant MAX_GAP = 7;                // most missed days in a row a shield or a repair can cover
    uint256 private constant REFERRAL_STREAK = 3;        // friend's streak that earns the reward
    uint256 private constant MAX_REFERRAL_REWARDS = 20;  // per referrer

    event PetFed(address indexed owner, uint256 newHealth, uint256 newXp);
    event ItemPurchased(address indexed buyer, string item);
    event ItemPurchasedWithUSDT(address indexed buyer, string item, uint256 usdtAmount);
    event PetBorn(address indexed owner);
    event NamesUpdated(address indexed owner, string username, string petName);
    event BoostActivated(address indexed owner, uint256 endTime);
    event ShieldAdded(address indexed owner, uint256 newCount);
    event DonationSent(address indexed to, uint256 amount);
    event UserDeleted(address indexed owner);
    event PetMigrated(address indexed from, address indexed to);
    event LaunchDiscountSet(uint256 discountBps, uint256 discountEndTime);
    event FocusSessionRecorded(
        address indexed owner,
        uint256 duration,
        uint256 xpEarned,
        uint256 newTotalFocusTime,
        uint256 streak,
        uint256 newHealth
    );

    event ItemGifted(address indexed from, address indexed to, string item);
    event ItemSet(string item, uint256 gPrice, uint256 usdtPrice, uint256 maxSupply, uint256 endsAt, Needs needs);
    event PowerSet(string item, Power power);
    event CalmUntil(address indexed owner, uint256 endTime);
    event ShopPaused(bool gPaused, bool usdtPaused);
    event StreakMilestone(address indexed owner, uint256 streak);
    event StreakLost(address indexed owner, uint256 streak);
    event ReferrerSet(address indexed user, address indexed referrer);
    event ReferralRewarded(address indexed user, address indexed referrer);

    event SeasonStarted(uint256 at);
    event PetReset(address indexed owner, uint256 xp, uint256 focusTime, uint256 bestStreak); // what it had before

    error TooLong();
    error InvalidAddress();
    error NoPetFound();
    error InvalidDiscount();
    error InvalidId();
    error ItemExists();
    error CheckGDecimals();
    error CheckUSDTDecimals();
    error CosmeticsOnly();
    error OnlyG();
    error UnknownItem();
    error SettlePledgeFirst();
    error NotClaimable();
    error ShopIsPaused();
    error NotForSale();
    error WrongAmount();
    error PriceTooLow();
    error FriendHasNoPet();
    error NoLongerAvailable();
    error PetIsAlive();
    error NoStreakToRepair();
    error AlreadyOwned();
    error StreakTooShort();
    error NotUnlockedYet();
    error SoldOut();
    error ItemNotOwned();
    error SessionOverlapsAnother();
    error InvalidSessionLength();
    error OnlyPledges();
    error AlreadyHaveAPet();
    error ReferrerAlreadySet();
    error TooLate();
    error InvalidReferrer();
    error UsernameTaken();
    error PetNameTooLong();
    error InvalidUsername();
    error SourceHasNoPet();
    error CannotMigrateToSameAddress();
    error TargetAlreadyHasAPet();
    error Disabled();

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(address _goodDollar, address _ubiPool, address _cfaForwarder) public initializer {
        __Ownable_init(msg.sender);
        __UUPSUpgradeable_init();
        __ReentrancyGuard_init();

        goodDollar = IERC20(_goodDollar);
        ubiPool = _ubiPool;
        cfaForwarder = _cfaForwarder;
        treasury = 0xB2914810724FE2Fb871960eB200Dea427854b1C7;
    }

    function _authorizeUpgrade(address newImplementation) internal override onlyOwner {}

    // ── Admin ─────────────────────────────────────────────────────────────────

    // Giving up ownership would end upgrades and every setting below for good.
    function renounceOwnership() public pure override {
        revert Disabled();
    }

    function setUbiPool(address _newPool) public onlyOwner {
        _requireAddress(_newPool);
        ubiPool = _newPool;
    }

    // Zero turns streaming rewards off.
    function setCfaForwarder(address _newForwarder) public onlyOwner {
        _requireContractOrZero(_newForwarder);
        cfaForwarder = _newForwarder;
    }

    function setTreasury(address _newTreasury) public onlyOwner {
        _requireAddress(_newTreasury);
        treasury = _newTreasury;
    }

    // Celo Mainnet USDT: 0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e
    function setUsdt(address _usdt) public onlyOwner {
        // Catches the wrong token: prices assume 6 decimals.
        require(IERC20Metadata(_usdt).decimals() == 6, CheckUSDTDecimals());
        usdt = IERC20(_usdt);
    }

    // The FocusForwarder contract, which lets players sign actions while someone
    // else pays the gas. It can act for any player, so only ever set the audited
    // forwarder here. Zero turns gasless requests off.
    function setTrustedForwarder(address _forwarder) external onlyOwner {
        _requireContractOrZero(_forwarder);
        trustedForwarder = _forwarder;
    }

    // Free 2x XP for new pets, e.g. 1 days. 0 = off.
    function setWelcomeBoost(uint256 duration) external onlyOwner {
        require(duration <= 7 days, TooLong());
        welcomeBoost = duration;
    }

    // Stop sales in one or both currencies, e.g. while the G$ token is paused.
    // Focusing is never blocked.
    function setShopPaused(bool _gPaused, bool _usdtPaused) external onlyOwner {
        gPaused = _gPaused;
        usdtPaused = _usdtPaused;
        emit ShopPaused(_gPaused, _usdtPaused);
    }

    // The FocusPledges contract, which may award bonus XP for a kept pledge.
    function setPledges(address _pledges) external onlyOwner {
        _requireContractOrZero(_pledges);
        pledges = _pledges;
    }

    // Recover tokens sent here by mistake. This contract never holds tokens
    // for players: purchases are passed on in the same transaction.
    function rescueToken(IERC20 token, address to, uint256 amount) external onlyOwner {
        _requireAddress(to);
        token.safeTransfer(to, amount);
    }

    function _requireAddress(address a) internal pure {
        require(a != address(0), InvalidAddress());
    }

    function _requireContractOrZero(address a) internal view {
        require(a == address(0) || a.code.length > 0, InvalidAddress());
    }

    // ── Modifiers ─────────────────────────────────────────────────────────────

    modifier hasPet() {
        _requirePet(_player());
        _joinSeason(_player());
        _;
    }

    // Who is playing. For a gasless request it's the player who signed it: the
    // trusted forwarder has checked the signature and added their address to
    // the end of the call. Only player functions use this. Owner, G$ and
    // pledge checks use msg.sender, so a signed request can't reach them.
    function _player() internal view returns (address) {
        if (msg.sender == trustedForwarder && msg.data.length >= 24) {
            return address(bytes20(msg.data[msg.data.length - 20:]));
        }
        return msg.sender;
    }

    // The forwarder checks this before passing a request on.
    function isTrustedForwarder(address forwarder) external view returns (bool) {
        return forwarder != address(0) && forwarder == trustedForwarder;
    }

    function _requirePet(address user) internal view {
        require(pets[user].birthTime > 0, NoPetFound());
    }

    // ── Internal helpers ──────────────────────────────────────────────────────

    function _initPet(address owner) internal {
        pets[owner] = Pet({
            xp: 0,
            health: MAX_HEALTH,
            lastInteraction: block.timestamp,
            birthTime: block.timestamp,
            username: "",
            petName: "Unnamed Egg",
            streak: 1,
            lastDailySession: block.timestamp,
            boostEndTime: welcomeBoost > 0 ? block.timestamp + welcomeBoost : 0,
            shieldCount: 0,
            activeCosmetic: "",
            totalDonated: 0,
            totalFocusTime: 0
        });
        totalUsers += 1;
        emit PetBorn(owner);
    }

    // ── Seasons ───────────────────────────────────────────────────────────────
    // Starting a season sends every pet back to 0 XP. Nobody has to do anything:
    // each pet is reset by its player's next action, and the app shows it as
    // reset until then. Items, shields, boosts and pet names are kept. A username
    // is kept once its holder is back; until then PetRules may give it away.
    function startSeason() external onlyOwner {
        seasonStart = block.timestamp;
        emit SeasonStarted(block.timestamp);
    }

    function _joinSeason(address user) internal {
        Pet storage pet = pets[user];
        if (pet.birthTime == 0 || pet.birthTime >= seasonStart) return;
        emit PetReset(user, pet.xp, pet.totalFocusTime, bestStreak(user));
        // Counts what was streamed before the pet's dates change.
        (uint256 rate, uint256 since) = _getFlow(user);
        _settlePet(user, rate, since);
        pet.xp = 0;
        pet.totalFocusTime = 0;
        pet.streak = 0;
        pet.lastDailySession = 0;
        pet.health = MAX_HEALTH;
        pet.birthTime = block.timestamp;
        _clearStreaks(user);
    }

    // The user's G$ stream to the UBI pool and when it last changed. If
    // Superfluid can't be read, streaming counts as off and the app keeps working.
    function _getFlow(address user) internal view returns (uint256 rate, uint256 since) {
        if (cfaForwarder == address(0)) return (0, 0);
        try ICFAv1Forwarder(cfaForwarder).getFlowInfo(address(goodDollar), user, ubiPool) returns (
            uint256 lastUpdated, int96 flowRate, uint256, uint256
        ) {
            if (flowRate > 0) return (uint256(int256(flowRate)), lastUpdated);
        } catch {}
        return (0, 0);
    }

    // Brings health and streamed impact up to date.
    function _settlePet(address user, uint256 rate, uint256 since) internal {
        Pet storage pet = pets[user];
        if (rate > 0) {
            // Count only time this stream really ran, not the time before it opened.
            uint256 from = since > pet.lastInteraction ? since : pet.lastInteraction;
            uint256 streamed = rate * (block.timestamp - from);
            pet.health = MAX_HEALTH;
            pet.totalDonated += streamed;
            totalCommunityImpact += streamed;
            totalVolumeG$ += streamed;
        } else {
            pet.health = _decayedHealth(user);
        }
        pet.lastInteraction = block.timestamp;
    }

    function _decayedHealth(address user) internal view returns (uint256) {
        Pet storage pet = pets[user];
        uint256 from = pet.lastInteraction;
        if (calmUntil[user] > from) from = min(calmUntil[user], block.timestamp);
        uint256 loss = ((block.timestamp - from) / 1 days) * DECAY_RATE_PER_DAY;
        return loss > pet.health ? 0 : pet.health - loss;
    }

    function _updateStreak(address user, Pet storage pet) internal {
        uint256 lastSessionDay = pet.lastDailySession / 1 days;
        uint256 currentDay = block.timestamp / 1 days;
        if (currentDay <= lastSessionDay) return;

        uint256 best = bestStreak(user);
        uint256 missed = currentDay - lastSessionDay - 1;
        if (missed == 0) {
            pet.streak += 1;
            best = _reachStreak(user, best, pet.streak);
        } else if (pet.shieldCount > 0 && missed <= MAX_GAP) {
            pet.shieldCount -= 1;
            emit ShieldAdded(user, pet.shieldCount);
        } else {
            if (pet.streak >= 3 && missed <= MAX_GAP) {
                lostStreak[user] = pet.streak;
                repairUntil[user] = block.timestamp + REPAIR_WINDOW;
                emit StreakLost(user, pet.streak);
            }
            pet.streak = 1;
        }
        longestStreak[user] = best;
        pet.lastDailySession = block.timestamp;
    }

    // A free shield the first time a player's best streak passes each milestone.
    // Returns the new best streak.
    function _reachStreak(address user, uint256 best, uint256 streak) internal returns (uint256) {
        if (streak <= best) return best;
        if (_milestones(streak) > _milestones(best)) {
            _addShields(user, 1);
            emit StreakMilestone(user, streak);
        }
        return streak;
    }

    function _milestones(uint256 streak) internal pure returns (uint256) {
        return streak >= 365 ? 4 : streak >= 100 ? 3 : streak >= 30 ? 2 : streak >= 7 ? 1 : 0;
    }

    function _addShields(address user, uint256 amount) internal {
        uint256 count = pets[user].shieldCount += amount;
        emit ShieldAdded(user, count);
    }

    function _getStreamMultiplier(uint256 flowRateAmount) internal pure returns (uint256) {
        if (flowRateAmount >= 38000 * 1e9) return 170;
        if (flowRateAmount >= 19000 * 1e9) return 140;
        if (flowRateAmount >= 3800 * 1e9) return 120;
        return 100;
    }

    function _awardRewards(address user, Pet storage pet, uint256 duration, uint256 multiplier) internal {
        uint256 bonus = (pet.streak > 1) ? min(20, (pet.streak - 1) * 5) : 0;
        bonus += powers[activeSpirit[user]].xpPercent;
        uint256 baseXP = duration + (duration * bonus / 100);
        uint256 finalXP = (baseXP * multiplier) / 100;

        pet.xp += block.timestamp < pet.boostEndTime ? finalXP * 2 : finalXP;
        pet.health = min(MAX_HEALTH, pet.health + 5);
        pet.totalFocusTime += duration;
        totalGlobalFocusTime += duration;
    }

    // ── Launch discount ───────────────────────────────────────────────────────
    // Applies to USDT prices. Set bps to e.g. 3000 for 30% off and endTime to a
    // Unix timestamp; it expires by itself. Set bps = 0 to stop it early.
    function setLaunchDiscount(uint256 bps, uint256 endTime) external onlyOwner {
        require(bps < 10000, InvalidDiscount());
        discountBps = bps;
        discountEndTime = endTime;
        emit LaunchDiscountSet(bps, endTime);
    }

    function _discountedPrice(uint256 basePrice) internal view returns (uint256) {
        if (discountBps > 0 && block.timestamp < discountEndTime) {
            return basePrice - (basePrice * discountBps / 10000);
        }
        return basePrice;
    }

    // ── Shop catalogue ────────────────────────────────────────────────────────
    // Built in: "FOOD", "SUPER_FOOD", "ENERGY_DRINK", "SHIELD", "REVIVE",
    // "STREAK_REPAIR", "sunglasses", "crown". The owner can add more cosmetics.

    function getItem(string memory id) external view returns (Item memory) {
        return _item(keccak256(bytes(id)));
    }

    // Reverts for anything unknown, so an unknown item can never be sold.
    function _item(bytes32 key) internal view returns (Item memory it) {
        it = _items[key];
        if (it.exists) return it;
        it.exists = true;
        (it.gPrice, it.usdtPrice, it.isCosmetic) = PetRules.builtInItem(key);
    }

    // Change an existing item. All values are replaced, so pass the ones you
    // want to keep. Set endsAt to a past time to retire it.
    function setItem(string memory id, uint128 gPrice, uint64 usdtPrice, uint32 maxSupply, uint40 endsAt, Needs memory needs) external onlyOwner {
        Item memory it = _item(keccak256(bytes(id)));
        _saveItem(id, it, gPrice, usdtPrice, maxSupply, endsAt, needs);
    }

    // Add a cosmetic. With both prices 0 and something in `needs`, players earn
    // it for free with claimCosmetic instead of buying it.
    function addCosmetic(string memory id, uint128 gPrice, uint64 usdtPrice, uint32 maxSupply, uint40 endsAt, Needs memory needs) external onlyOwner {
        bytes32 key = keccak256(bytes(id));
        _requireNewId(id, key);
        require(!_items[key].exists, ItemExists());
        Item memory it;
        it.exists = true;
        it.isCosmetic = true;
        cosmeticIds.push(id);
        _saveItem(id, it, gPrice, usdtPrice, maxSupply, endsAt, needs);
    }

    function _saveItem(string memory id, Item memory it, uint128 gPrice, uint64 usdtPrice, uint32 maxSupply, uint40 endsAt, Needs memory needs) internal {
        // Bounds catch a price typed with the wrong number of decimals.
        require(gPrice == 0 || (gPrice >= 1 ether && gPrice <= 1e9 ether), CheckGDecimals());
        require(usdtPrice == 0 || (usdtPrice >= 10_000 && usdtPrice <= 1_000e6), CheckUSDTDecimals());
        require(it.isCosmetic || (maxSupply == 0 && !_any(needs.streak, needs.xp, needs.focus)), CosmeticsOnly());
        it.gPrice = gPrice;
        it.usdtPrice = usdtPrice;
        it.maxSupply = maxSupply;
        it.endsAt = endsAt;
        it.needsStreak = needs.streak;
        it.needsXp = needs.xp;
        it.needsFocus = needs.focus;
        _items[keccak256(bytes(id))] = it;
        emit ItemSet(id, gPrice, usdtPrice, maxSupply, endsAt, needs);
    }

    // Say what an item does. A new id becomes a power-up, which goes on sale once
    // setItem gives it a price. For a cosmetic this makes it a spirit.
    function setPower(string memory id, Power memory power) external onlyOwner {
        bytes32 key = keccak256(bytes(id));
        _requireNewId(id, key);
        // A spirit only lends XP, a power-up never does.
        bool instant = _any(power.boostHours, power.calmDays, power.shields);
        require(_items[key].isCosmetic ? !instant : instant && power.xpPercent == 0, CosmeticsOnly());
        require(power.boostHours <= 30 * 24 && power.calmDays <= 30 && power.shields <= 10 && power.xpPercent <= 10, TooLong());
        _items[key].exists = true;
        powers[key] = power;
        emit PowerSet(id, power);
    }

    function _any(uint256 streak, uint256 xp, uint256 focus) internal pure returns (bool) {
        return streak + xp + focus > 0;
    }

    function _requireNewId(string memory id, bytes32 key) internal pure {
        bool builtIn = key == FOOD || key == SUPER_FOOD || key == ENERGY_DRINK || key == SHIELD || key == REVIVE
            || key == STREAK_REPAIR || key == SUNGLASSES || key == CROWN;
        require(!builtIn && bytes(id).length > 0 && bytes(id).length <= 32, InvalidId());
    }

    // Cosmetics added after launch (sunglasses and crown are built in).
    function cosmeticCount() external view returns (uint256) {
        return cosmeticIds.length;
    }

    // ── Buying ────────────────────────────────────────────────────────────────
    // `recipient` can be a friend who has a pet: that makes it a gift.
    // `maxPrice` is the most the buyer agrees to pay; they're charged the item's price.

    function buyWithG(string memory id, address recipient, uint256 maxPrice) external {
        _buy(_player(), recipient, id, false, maxPrice, false);
    }

    function buyWithUSDT(string memory id, address recipient, uint256 maxPrice) external {
        _buy(_player(), recipient, id, true, maxPrice, false);
    }

    // One-step G$ payment, no approval needed. The G$ token calls this during
    // goodDollar.transferAndCall(focusPet, price, abi.encode(itemId, recipient)).
    // If anything reverts here the whole transaction does, and the G$ stays put.
    function onTokenTransfer(address from, uint256 amount, bytes calldata data) external returns (bool) {
        require(msg.sender == address(goodDollar), OnlyG());
        (string memory id, address recipient) = abi.decode(data, (string, address));
        _buy(from, recipient, id, false, amount, true);
        return true;
    }

    // The functions the current app uses. Keep them working.
    function buyFood() public { _buySelf("FOOD", false, type(uint256).max); }
    function buySuperFood() public { _buySelf("SUPER_FOOD", false, type(uint256).max); }
    function buyEnergyDrink() public { _buySelf("ENERGY_DRINK", false, type(uint256).max); }
    function buyShield() public { _buySelf("SHIELD", false, type(uint256).max); }
    function revivePet() public { _buySelf("REVIVE", false, type(uint256).max); }
    function buyFoodWithUSDT() public { _buySelf("FOOD", true, type(uint256).max); }
    function buySuperFoodWithUSDT() public { _buySelf("SUPER_FOOD", true, type(uint256).max); }
    function buyEnergyDrinkWithUSDT() public { _buySelf("ENERGY_DRINK", true, type(uint256).max); }
    function buyShieldWithUSDT() public { _buySelf("SHIELD", true, type(uint256).max); }
    function revivePetWithUSDT() public { _buySelf("REVIVE", true, type(uint256).max); }

    function _buySelf(string memory id, bool inUsdt, uint256 maxPrice) internal {
        address user = _player();
        _buy(user, user, id, inUsdt, maxPrice, false);
    }

    // `maxPrice` is in whole G$ here.
    function buyCosmetic(string memory cosmeticId, uint256 maxPrice) public {
        _buyCosmetic(cosmeticId, false, maxPrice * 1 ether);
    }

    // `maxPrice` has 6 decimals.
    function buyCosmeticWithUSDT(string memory cosmeticId, uint256 maxPrice) public {
        _buyCosmetic(cosmeticId, true, maxPrice);
    }

    function _buyCosmetic(string memory id, bool inUsdt, uint256 maxPrice) internal {
        require(_item(keccak256(bytes(id))).isCosmetic, UnknownItem());
        _buySelf(id, inUsdt, maxPrice);
    }

    // Take a cosmetic that is earned (streak, XP or focus time) instead of bought.
    function claimCosmetic(string memory cosmeticId) external hasPet {
        bytes32 key = keccak256(bytes(cosmeticId));
        Item memory it = _item(key);
        require(it.isCosmetic && it.gPrice == 0 && it.usdtPrice == 0 && _any(it.needsStreak, it.needsXp, it.needsFocus), NotClaimable());
        _giveCosmetic(_player(), cosmeticId, key, it);
        emit ItemPurchased(_player(), cosmeticId);
    }

    // `received` is true when the G$ is already here (one-step payment).
    function _buy(address payer, address recipient, string memory id, bool inUsdt, uint256 maxPrice, bool received) internal nonReentrant {
        require(!(inUsdt ? usdtPaused : gPaused), ShopIsPaused());
        bytes32 key = keccak256(bytes(id));
        Item memory it = _item(key);
        uint256 price = inUsdt ? _discountedPrice(it.usdtPrice) : it.gPrice;
        require(price > 0, NotForSale());
        if (received) require(maxPrice == price, WrongAmount());
        else require(maxPrice >= price, PriceTooLow());

        if (pets[recipient].birthTime == 0) {
            require(recipient == payer, FriendHasNoPet());
            _initPet(recipient);
        }
        _joinSeason(recipient);
        (uint256 rate, uint256 since) = _getFlow(recipient);
        _settlePet(recipient, rate, since);
        _deliver(recipient, id, key, it);

        if (inUsdt) {
            usdt.safeTransferFrom(payer, treasury, price);
            totalVolumeUSDT += price;
            emit ItemPurchasedWithUSDT(payer, id, price);
        } else {
            _takeG(payer, price, received);
            emit ItemPurchased(payer, id);
        }
        if (recipient != payer) emit ItemGifted(payer, recipient, id);
    }

    // Splits a G$ payment: 90% treasury, 10% UBI pool.
    function _takeG(address payer, uint256 amount, bool received) internal {
        uint256 ubiFee = (amount * FEE_PERCENTAGE) / 100;
        if (received) {
            goodDollar.safeTransfer(treasury, amount - ubiFee);
            goodDollar.safeTransfer(ubiPool, ubiFee);
        } else {
            goodDollar.safeTransferFrom(payer, treasury, amount - ubiFee);
            goodDollar.safeTransferFrom(payer, ubiPool, ubiFee);
        }
        if (pets[payer].birthTime > 0) pets[payer].totalDonated += ubiFee;
        totalCommunityImpact += ubiFee;
        totalVolumeG$ += amount;
        emit DonationSent(ubiPool, ubiFee);
    }

    // Gives an item to a pet whose health is already up to date.
    function _deliver(address user, string memory id, bytes32 key, Item memory it) internal {
        Pet storage pet = pets[user];
        if (it.isCosmetic) {
            _giveCosmetic(user, id, key, it);
            return;
        }
        require(it.endsAt == 0 || block.timestamp <= it.endsAt, NoLongerAvailable());

        if (key == SHIELD) {
            _addShields(user, 1);
            return;
        }
        if (key == ENERGY_DRINK) {
            _boost(user, pet, 24);
            return;
        }
        if (key == FOOD) {
            pet.health = min(MAX_HEALTH, pet.health + 20);
        } else if (key == SUPER_FOOD) {
            pet.health = MAX_HEALTH;
        } else if (key == REVIVE) {
            require(pet.health == 0, PetIsAlive());
            pet.health = 50;
        } else if (key != STREAK_REPAIR) {
            _usePower(user, pet, powers[key]);
            return;
        } else {
            // STREAK_REPAIR: the old streak plus the days since.
            uint256 lost = lostStreak[user];
            require(lost > 0 && block.timestamp <= repairUntil[user], NoStreakToRepair());
            delete lostStreak[user];
            longestStreak[user] = _reachStreak(user, bestStreak(user), pet.streak + lost);
            pet.streak += lost;
        }
        emit PetFed(user, pet.health, pet.xp);
    }

    function _usePower(address user, Pet storage pet, Power memory power) internal {
        if (power.boostHours > 0) _boost(user, pet, power.boostHours);
        if (power.shields > 0) _addShields(user, power.shields);
        if (power.calmDays > 0) {
            calmUntil[user] = _later(calmUntil[user]) + power.calmDays * 1 days;
            emit CalmUntil(user, calmUntil[user]);
        }
    }

    function _boost(address user, Pet storage pet, uint256 hoursLong) internal {
        pet.boostEndTime = _later(pet.boostEndTime) + hoursLong * 1 hours;
        emit BoostActivated(user, pet.boostEndTime);
    }

    // Something bought again before it ran out adds to what is left.
    function _later(uint256 endTime) internal view returns (uint256) {
        return endTime > block.timestamp ? endTime : block.timestamp;
    }

    // One spirit at a time: the one put on last.
    function _wearSpirit(address user, bytes32 key, bool worn) internal {
        if (powers[key].xpPercent == 0) return;
        if (worn) activeSpirit[user] = key;
        else if (activeSpirit[user] == key) delete activeSpirit[user];
    }

    function _giveCosmetic(address user, string memory id, bytes32 key, Item memory it) internal {
        require(it.endsAt == 0 || block.timestamp <= it.endsAt, NoLongerAvailable());
        require(!ownedCosmetics[user][id], AlreadyOwned());
        require(bestStreak(user) >= it.needsStreak, StreakTooShort());
        require(pets[user].xp >= it.needsXp && pets[user].totalFocusTime >= it.needsFocus, NotUnlockedYet());
        if (it.maxSupply > 0) {
            require(it.sold < it.maxSupply, SoldOut());
            _items[key].sold = it.sold + 1;
        }
        ownedCosmetics[user][id] = true;
        isCosmeticEquipped[user][id] = true;
        _wearSpirit(user, key, true);
        if (key != SUNGLASSES && key != CROWN) ownedList[user].push(id);
    }

    function toggleCosmetic(string memory cosmeticId) public hasPet {
        address user = _player();
        require(ownedCosmetics[user][cosmeticId], ItemNotOwned());
        bool worn = !isCosmeticEquipped[user][cosmeticId];
        isCosmeticEquipped[user][cosmeticId] = worn;
        _wearSpirit(user, keccak256(bytes(cosmeticId)), worn);
        emit ItemPurchased(user, cosmeticId);
    }

    // ── Focus sessions ────────────────────────────────────────────────────────

    // Records a finished session. The first call also hatches the pet; the app
    // hatches with a 1-second session, so a first call may be shorter than usual.
    function focusSession(uint256 sessionDurationSeconds) public {
        _focus(_player(), sessionDurationSeconds);
    }

    // Nobody can record more focus time than has really passed. Each session
    // uses up its own length of clock time, starting at most SESSION_BACKLOG ago.
    function _useSessionTime(address user, uint256 duration) internal {
        uint256 start = _sessionStart(user);
        require(start + duration <= block.timestamp, SessionOverlapsAnother());
        sessionTimeUsedUntil[user] = start + duration;
    }

    function _sessionStart(address user) internal view returns (uint256) {
        uint256 earliest = block.timestamp - SESSION_BACKLOG;
        uint256 used = sessionTimeUsedUntil[user];
        return used > earliest ? used : earliest;
    }

    function _focus(address user, uint256 duration) internal {
        Pet storage pet = pets[user];
        bool isNew = pet.birthTime == 0;
        require(duration <= MAX_SESSION && (isNew || duration >= MIN_SESSION), InvalidSessionLength());
        if (isNew) _initPet(user);
        _joinSeason(user);
        _useSessionTime(user, duration);

        uint256 xpBefore = pet.xp;
        (uint256 rate, uint256 since) = _getFlow(user);
        _settlePet(user, rate, since);
        _updateStreak(user, pet);
        // The stream must have run for at least half the session to boost it, so
        // it can't be opened just before saving and closed right after.
        _awardRewards(user, pet, duration, since + duration / 2 <= block.timestamp ? _getStreamMultiplier(rate) : 100);

        totalFocusSessions += 1;
        focusedOn[user][block.timestamp / 1 days] += duration;
        _rewardReferral(user, pet);

        emit FocusSessionRecorded(user, duration, pet.xp - xpBefore, pet.totalFocusTime, pet.streak, pet.health);
        emit PetFed(user, pet.health, pet.xp);
    }

    // Bonus XP for a kept pledge, sent by the FocusPledges contract.
    function awardPledgeXp(address user, uint256 xp) external {
        require(msg.sender == pledges, OnlyPledges());
        Pet storage pet = pets[user];
        if (pet.birthTime == 0) return;
        _joinSeason(user);
        pet.xp += xp;
        emit PetFed(user, pet.health, pet.xp);
    }

    // ── Hatching with a name, and referrals ───────────────────────────────────

    // Hatch, name the pet and record who invited you, in one transaction.
    // Pass empty names or a zero referrer to skip them.
    function hatch(string memory _username, string memory _petName, address referrer) external {
        address user = _player();
        require(pets[user].birthTime == 0, AlreadyHaveAPet());
        _initPet(user);
        _setNames(user, _username, bytes(_petName).length > 0 ? _petName : "Unnamed Egg");
        if (referrer != address(0)) _setReferrer(user, referrer);
    }

    // For a pet hatched without one. Signed by the new player, so nobody can
    // claim someone else as their referral.
    function setReferrer(address referrer) external hasPet {
        _setReferrer(_player(), referrer);
    }

    function _setReferrer(address user, address referrer) internal {
        require(referredBy[user] == address(0), ReferrerAlreadySet());
        uint256 born = pets[user].birthTime;
        require(block.timestamp <= born + 7 days, TooLate());
        // An older pet: rules out inviting yourself and inviting each other.
        uint256 referrerBorn = pets[referrer].birthTime;
        require(referrerBorn > 0 && referrerBorn < born, InvalidReferrer());
        referredBy[user] = referrer;
        emit ReferrerSet(user, referrer);
    }

    // Both get a shield once the new player reaches a 3-day streak.
    function _rewardReferral(address user, Pet storage pet) internal {
        if (pet.streak < REFERRAL_STREAK) return;
        address referrer = referredBy[user];
        if (referrer == address(0) || referralRewarded[user]) return;
        referralRewarded[user] = true;
        _addShields(user, 1);
        if (pets[referrer].birthTime > 0 && referralCount[referrer] < MAX_REFERRAL_REWARDS) {
            referralCount[referrer] += 1;
            _addShields(referrer, 1);
        }
        emit ReferralRewarded(user, referrer);
    }

    // ── Names ─────────────────────────────────────────────────────────────────

    function setNames(string memory _username, string memory _petName) public hasPet {
        _setNames(_player(), _username, _petName);
    }

    // Removes an offensive name without touching the player's progress.
    function adminClearNames(address user) external onlyOwner {
        _requirePet(user);
        _setNames(user, "", "Unnamed Egg");
    }

    function _setNames(address user, string memory _username, string memory _petName) internal {
        PetRules.setNames(usernameToAddress, pets, user, _username, _petName, seasonStart);
    }

    // ── Deleting ──────────────────────────────────────────────────────────────

    function deleteUser() public hasPet {
        _clearUserData(_player());
    }

    function adminDeleteUser(address _user) public onlyOwner {
        _requirePet(_user);
        _clearUserData(_user);
    }

    function _clearUserData(address _user) internal {
        PetRules.releaseName(usernameToAddress, _user, pets[_user].username);
        _clearCosmetics(_user);
        _clearProgress(_user);
        delete pets[_user];
        if (totalUsers > 0) totalUsers -= 1;
        emit UserDeleted(_user);
    }

    function _clearProgress(address user) internal {
        // Unless it already paid out, the next pet here may name its own referrer.
        if (!referralRewarded[user]) delete referredBy[user];
        _clearStreaks(user);
    }

    function _clearStreaks(address user) internal {
        delete longestStreak[user];
        delete lostStreak[user];
        delete repairUntil[user];
    }

    function _clearCosmetics(address user) internal {
        PetRules.clearWardrobe(ownedCosmetics, isCosmeticEquipped, ownedList, user);
        delete activeSpirit[user];
        delete calmUntil[user];
    }

    // ── Pet migration ─────────────────────────────────────────────────────────
    // Moves all pet data (XP, health, streak, cosmetics, username) to an address
    // that has no pet, so an existing player's data is never overwritten.
    //
    // What is NOT migrated:
    //   • ERC-20 balances (G$ / USDT) — user must transfer tokens themselves
    //   • ERC-20 allowances       — newAddress must re-approve the contract
    //   • Superfluid streams      — user must stop on old address, restart on new
    //   • GoodDollar verification — tied to old address in GoodDollar's registry
    //   • An open pledge          — must be settled first
    //
    // totalUsers is intentionally unchanged: one pet moves, none is created.
    function migratePet(address newAddress) external hasPet {
        _executeMigration(_player(), newAddress);
    }

    // Owner-callable version for users whose Privy/Web3Auth wallets have no
    // CELO to pay gas. User contacts support, proves ownership of both
    // addresses off-chain, and the owner executes on their behalf.
    function adminMigratePet(address from, address to) external onlyOwner {
        require(pets[from].birthTime > 0, SourceHasNoPet());
        _executeMigration(from, to);
    }

    function _executeMigration(address from, address to) internal {
        _requireAddress(to);
        require(from != to, CannotMigrateToSameAddress());
        require(pets[to].birthTime == 0, TargetAlreadyHasAPet());

        if (pledges != address(0)) {
            (uint128 open, , , , ) = IFocusPledges(pledges).pledges(from);
            require(open == 0, SettlePledgeFirst());
        }

        PetRules.moveName(usernameToAddress, from, to, pets[from].username);
        PetRules.moveWardrobe(ownedCosmetics, isCosmeticEquipped, ownedList, from, to);
        activeSpirit[to] = activeSpirit[from];
        calmUntil[to] = calmUntil[from];

        pets[to] = pets[from];
        longestStreak[to] = longestStreak[from];
        lostStreak[to] = lostStreak[from];
        repairUntil[to] = repairUntil[from];

        // Limits follow the pet, so moving can't be used to reset them.
        if (sessionTimeUsedUntil[from] > sessionTimeUsedUntil[to]) sessionTimeUsedUntil[to] = sessionTimeUsedUntil[from];
        if (referredBy[to] == address(0)) referredBy[to] = referredBy[from];
        if (referralRewarded[from]) referralRewarded[to] = true;
        if (referralCount[from] > referralCount[to]) referralCount[to] = referralCount[from];

        _clearCosmetics(from);
        _clearProgress(from);
        delete pets[from];

        emit PetMigrated(from, to);
    }

    // ── Views ─────────────────────────────────────────────────────────────────

    // What the app needs to show right now. The health in pets() is only as fresh as
    // the player's last action; this one includes the decay since then.
    function getStatus(address user) external view returns (uint256 health, uint256 focusSecondsAvailable, uint256 best, uint256 repairableStreak, uint256 calmEnds, uint256 spiritXpPercent) {
        Pet storage pet = pets[user];
        (uint256 rate, ) = _getFlow(user);
        health = pet.birthTime == 0 ? 0 : rate > 0 ? MAX_HEALTH : _decayedHealth(user);
        focusSecondsAvailable = block.timestamp - _sessionStart(user);
        best = bestStreak(user);
        repairableStreak = block.timestamp <= repairUntil[user] ? lostStreak[user] : 0;
        calmEnds = calmUntil[user];
        spiritXpPercent = powers[activeSpirit[user]].xpPercent;
    }

    function bestStreak(address user) public view returns (uint256) {
        uint256 current = pets[user].streak;
        return longestStreak[user] > current ? longestStreak[user] : current;
    }

    function ownedCosmeticIds(address user) external view returns (string[] memory) {
        return PetRules.ownedIds(ownedCosmetics, ownedList, user);
    }

    // ── Storage variables appended to preserve upgrade layout ─────────────────
    // WARNING: never reorder or remove any of these.

    mapping(address => mapping(string => bool)) public ownedCosmetics;
    address public cfaForwarder;
    uint256 public totalCommunityImpact;
    mapping(address => mapping(string => bool)) public isCosmeticEquipped;
    uint256 public totalUsers;
    uint256 public totalFocusSessions;
    uint256 public totalGlobalFocusTime;
    uint256 public totalVolumeG$;
    address public treasury;
    mapping(string => address) public usernameToAddress;

    // V2 additions — appended after all V1 storage
    IERC20 public usdt;
    uint256 public totalVolumeUSDT;

    // V3 additions — launch discount (auto-expires at discountEndTime)
    uint256 public discountBps;      // e.g. 3000 = 30% off; 0 = no discount
    uint256 public discountEndTime;  // Unix timestamp; discount inactive after this

    // V4 additions
    mapping(bytes32 => Item) internal _items;                // keccak256(id) => item, once changed or added
    string[] public cosmeticIds;                             // cosmetics added with addCosmetic
    mapping(address => string[]) internal ownedList;         // added cosmetics a player owns
    mapping(address => uint256) public sessionTimeUsedUntil; // focus time recorded up to this moment
    mapping(address => uint256) public longestStreak;        // use bestStreak() to read it
    mapping(address => uint256) public lostStreak;
    mapping(address => uint256) public repairUntil;
    mapping(address => address) public referredBy;
    mapping(address => bool) public referralRewarded;
    mapping(address => uint256) public referralCount;        // rewards earned by a referrer
    mapping(address => mapping(uint256 => uint256)) public focusedOn; // player => UTC day number => seconds
    uint256 public welcomeBoost;
    address public pledges;                                  // FocusPledges contract
    bool public gPaused;
    bool public usdtPaused;
    address public trustedForwarder;                         // FocusForwarder contract; 0 = gasless off
    uint256 public seasonStart;                              // pets born before this start again; 0 = no season yet
    mapping(bytes32 => Power) internal powers;               // keccak256(id) => what an added item does
    mapping(address => bytes32) internal activeSpirit;       // the worn spirit that lends XP
    mapping(address => uint256) internal calmUntil;          // health doesn't drop before this

    // ── Utilities ─────────────────────────────────────────────────────────────

    function min(uint256 a, uint256 b) internal pure returns (uint256) {
        return a < b ? a : b;
    }
}
