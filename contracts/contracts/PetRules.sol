// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

// Never change this struct: the app and the subgraph decode it field by field.
struct Pet {
    uint256 xp;
    uint256 health;
    uint256 lastInteraction;
    uint256 birthTime;
    string username;
    string petName;
    uint256 streak;
    uint256 lastDailySession;
    uint256 boostEndTime;
    uint256 shieldCount;
    string activeCosmetic;
    uint256 totalDonated;
    uint256 totalFocusTime;
}

// The parts of FocusPet that deal with names and wardrobes, and what the items it
// started with cost. They live here because a contract can't be bigger than 24,576
// bytes. The library has no storage, owner or money of its own: it runs inside
// FocusPet, on the storage FocusPet hands it.
library PetRules {
    error InvalidUsername();
    error UnknownItem();
    error UsernameTaken();
    error PetNameTooLong();
    event NamesUpdated(address indexed owner, string username, string petName);

    // ── Items ─────────────────────────────────────────────────────────────────

    // Default prices. The owner can change any of them with FocusPet.setItem, so
    // read the price actually charged from FocusPet.getItem.
    // Reverts for anything unknown, so an unknown item can never be sold.
    function builtInItem(bytes32 key) external pure returns (uint128 gPrice, uint64 usdtPrice, bool isCosmetic) {
        if (key == keccak256("FOOD")) return (10 ether, 100_000, false);
        if (key == keccak256("SUPER_FOOD")) return (30 ether, 250_000, false);
        if (key == keccak256("ENERGY_DRINK")) return (25 ether, 200_000, false);
        if (key == keccak256("SHIELD")) return (100 ether, 500_000, false);
        if (key == keccak256("REVIVE")) return (50 ether, 250_000, false);
        if (key == keccak256("STREAK_REPAIR")) return (150 ether, 750_000, false);
        if (key == keccak256("sunglasses")) return (50 ether, 500_000, true);
        if (key == keccak256("crown")) return (500 ether, 5_000_000, true);
        revert UnknownItem();
    }

    // ── Names ─────────────────────────────────────────────────────────────────

    // Once a new season starts, a name goes to whoever asks first if its holder
    // hasn't been back. People who played shortly before the season get two weeks.
    uint256 internal constant RECENT = 30 days;
    uint256 internal constant GRACE = 14 days;

    function setNames(
        mapping(string => address) storage holders,
        mapping(address => Pet) storage pets,
        address user,
        string memory username,
        string memory petName,
        uint256 seasonStart
    ) external {
        Pet storage pet = pets[user];
        // Rules apply to new names only, so older, longer ones can stay.
        if (!_same(username, pet.username)) {
            releaseName(holders, user, pet.username);
            if (bytes(username).length > 0) {
                string memory lowered = _checkedLower(username);
                _makeFree(holders, pets, user, username, seasonStart);
                _makeFree(holders, pets, user, lowered, seasonStart);
                holders[username] = user;
                holders[lowered] = user; // "Ali" also reserves "ali"
            }
            pet.username = username;
        }
        if (!_same(petName, pet.petName)) {
            require(bytes(petName).length <= 64, PetNameTooLong());
            pet.petName = petName;
        }
        emit NamesUpdated(user, username, petName);
    }

    // A few old players share a username, so only release what is really theirs.
    function releaseName(mapping(string => address) storage holders, address user, string memory name) public {
        _handOver(holders, user, address(0), name);
    }

    function moveName(mapping(string => address) storage holders, address from, address to, string memory name) external {
        _handOver(holders, from, to, name);
    }

    function _handOver(mapping(string => address) storage holders, address from, address to, string memory name) private {
        if (bytes(name).length == 0) return;
        if (holders[name] == from) holders[name] = to;
        string memory lowered = _lower(name);
        if (holders[lowered] == from) holders[lowered] = to;
    }

    function _gaveUpName(Pet storage holder, uint256 seasonStart) private view returns (bool) {
        // A pet that has joined the season was "born" in it.
        if (seasonStart == 0 || holder.birthTime >= seasonStart) return false;
        return holder.lastInteraction + RECENT < seasonStart || block.timestamp >= seasonStart + GRACE;
    }

    // Takes the name away from a holder who gave it up, so two pets never show the same one.
    function _makeFree(mapping(string => address) storage holders, mapping(address => Pet) storage pets, address user, string memory name, uint256 seasonStart) private {
        address holder = holders[name];
        if (holder == address(0) || holder == user) return;
        Pet storage old = pets[holder];
        require(_gaveUpName(old, seasonStart), UsernameTaken());
        if (_same(_lower(old.username), _lower(name))) {
            releaseName(holders, holder, old.username);
            old.username = "";
            emit NamesUpdated(holder, "", old.petName);
        }
    }

    function _same(string memory a, string memory b) private pure returns (bool) {
        return keccak256(bytes(a)) == keccak256(bytes(b));
    }

    function _lower(string memory s) private pure returns (string memory) {
        bytes memory b = bytes(s);
        bytes memory out = new bytes(b.length);
        for (uint256 i; i < b.length; i++) {
            out[i] = (b[i] >= 0x41 && b[i] <= 0x5A) ? bytes1(uint8(b[i]) + 32) : b[i];
        }
        return string(out);
    }

    // 3 to 32 letters, digits or underscores: no invisible or look-alike characters.
    function _checkedLower(string memory s) private pure returns (string memory lowered) {
        lowered = _lower(s);
        bytes memory b = bytes(lowered);
        require(b.length >= 3 && b.length <= 32, InvalidUsername());
        for (uint256 i; i < b.length; i++) {
            bytes1 c = b[i];
            require((c >= 0x61 && c <= 0x7A) || (c >= 0x30 && c <= 0x39) || c == 0x5F, InvalidUsername());
        }
    }

    // ── Wardrobe ──────────────────────────────────────────────────────────────

    function clearWardrobe(
        mapping(address => mapping(string => bool)) storage owned,
        mapping(address => mapping(string => bool)) storage worn,
        mapping(address => string[]) storage added,
        address user
    ) public {
        string[] memory ids = ownedIds(owned, added, user);
        for (uint256 i; i < ids.length; i++) {
            delete owned[user][ids[i]];
            delete worn[user][ids[i]];
        }
        delete added[user];
    }

    function moveWardrobe(
        mapping(address => mapping(string => bool)) storage owned,
        mapping(address => mapping(string => bool)) storage worn,
        mapping(address => string[]) storage added,
        address from,
        address to
    ) external {
        string[] memory ids = ownedIds(owned, added, from);
        for (uint256 i; i < ids.length; i++) {
            owned[to][ids[i]] = true;
            worn[to][ids[i]] = worn[from][ids[i]];
        }
        added[to] = added[from];
        clearWardrobe(owned, worn, added, from);
    }

    // Items added later are kept in a list; the first two are not in it.
    function ownedIds(
        mapping(address => mapping(string => bool)) storage owned,
        mapping(address => string[]) storage added,
        address user
    ) public view returns (string[] memory ids) {
        string[] storage list = added[user];
        bool s = owned[user]["sunglasses"];
        bool c = owned[user]["crown"];
        uint256 n = list.length;
        ids = new string[](n + (s ? 1 : 0) + (c ? 1 : 0));
        for (uint256 i; i < n; i++) ids[i] = list[i];
        if (s) ids[n++] = "sunglasses";
        if (c) ids[n] = "crown";
    }
}
