// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/access/Ownable2Step.sol";
import "@openzeppelin/contracts/security/Pausable.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";

/// @title OdLagnaSeedStorageFinal
/// @notice Store user "seeds" (URL/title/tag/ipfs) with tombstone deletes, pagination, and ownership controls.
contract OdLagnaSeedStorageFinal is Ownable2Step, Pausable, ReentrancyGuard {
    struct Seed {
        string url;
        string title;
        uint256 timestamp;
        string tag;
        string ipfsHash;
        bool isPrivate;
        bool exists; // tombstone marker (true == present)
    }

    // Limits
    uint256 public constant MAX_URL_LENGTH = 512;
    uint256 public constant MAX_TITLE_LENGTH = 128;
    uint256 public constant MAX_TAG_LENGTH = 32;
    uint256 public constant MAX_IPFS_LENGTH = 128;
    uint256 public constant MAX_PAGE_SIZE = 100;

    mapping(address => uint256) public userSeedCount;
    mapping(address => mapping(uint256 => Seed)) private seeds;

    // Events (OpenZeppelin emits Pause/Unpause already; keep these for domain clarity)
    event SeedAdded(address indexed user, uint256 indexed seedId, string url, string tag, uint256 timestamp);
    event SeedDeleted(address indexed user, uint256 indexed seedId);
    event SeedUpdated(address indexed user, uint256 indexed seedId);
    event SeedPrivacyToggled(address indexed user, uint256 indexed seedId, bool isPrivate);

    modifier onlySeedOwner(uint256 seedId) {
        require(seeds[msg.sender][seedId].exists, "Seed: not found or not owner");
        _;
    }

    constructor() {
        // Ownable2Step sets owner to msg.sender by default
    }

    // ---------------------------------------------------------------------
    // Admin: pause/unpause (owner)
    // ---------------------------------------------------------------------
    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    // ---------------------------------------------------------------------
    // Add / update / delete / toggle privacy
    // ---------------------------------------------------------------------

    function addSeed(
        string calldata url,
        string calldata title,
        string calldata tag,
        string calldata ipfsHash,
        bool isPrivate
    ) external whenNotPaused nonReentrant {
        uint256 urlLen = bytes(url).length;
        uint256 titleLen = bytes(title).length;
        uint256 tagLen = bytes(tag).length;
        uint256 ipfsLen = bytes(ipfsHash).length;

        require(urlLen > 0 && urlLen <= MAX_URL_LENGTH, "Invalid URL length");
        require(titleLen > 0 && titleLen <= MAX_TITLE_LENGTH, "Invalid title length");
        require(tagLen <= MAX_TAG_LENGTH, "Tag too long");
        require(ipfsLen <= MAX_IPFS_LENGTH, "IPFS too long");

        // Basic prefix checks (not exhaustive URL validation)
        require(_hasPrefixCalldata(url, "http://") || _hasPrefixCalldata(url, "https://"), "URL must start http(s)");
        if (ipfsLen > 0) {
            require(_hasPrefixCalldata(ipfsHash, "Qm") || _hasPrefixCalldata(ipfsHash, "bafy"), "IPFS must look like CIDv0/v1");
        }

        uint256 nextId = userSeedCount[msg.sender];
        seeds[msg.sender][nextId] = Seed({
            url: url,
            title: title,
            timestamp: block.timestamp,
            tag: tag,
            ipfsHash: ipfsHash,
            isPrivate: isPrivate,
            exists: true
        });
        userSeedCount[msg.sender] = nextId + 1;

        emit SeedAdded(msg.sender, nextId, url, tag, block.timestamp);
    }

    /// @notice Tombstone-style delete (cheap for pagination; does not `delete` struct)
    function deleteSeed(uint256 seedId) external whenNotPaused nonReentrant onlySeedOwner(seedId) {
        seeds[msg.sender][seedId].exists = false;
        emit SeedDeleted(msg.sender, seedId);
    }

    function updateSeed(
        uint256 seedId,
        string calldata newUrl,
        string calldata newTitle,
        string calldata newTag,
        string calldata newIpfsHash
    ) external whenNotPaused nonReentrant onlySeedOwner(seedId) {
        require(bytes(newUrl).length > 0 && bytes(newUrl).length <= MAX_URL_LENGTH, "URL length");
        require(bytes(newTitle).length > 0 && bytes(newTitle).length <= MAX_TITLE_LENGTH, "Title length");
        require(bytes(newTag).length <= MAX_TAG_LENGTH, "Tag length");
        require(bytes(newIpfsHash).length <= MAX_IPFS_LENGTH, "IPFS length");

        // Basic prefix checks as before
        require(_hasPrefixCalldata(newUrl, "http://") || _hasPrefixCalldata(newUrl, "https://"), "URL must start http(s)");
        if (bytes(newIpfsHash).length > 0) {
            require(_hasPrefixCalldata(newIpfsHash, "Qm") || _hasPrefixCalldata(newIpfsHash, "bafy"), "IPFS must look like CIDv0/v1");
        }

        Seed storage s = seeds[msg.sender][seedId];
        s.url = newUrl;
        s.title = newTitle;
        s.tag = newTag;
        s.ipfsHash = newIpfsHash;
        s.timestamp = block.timestamp;

        emit SeedUpdated(msg.sender, seedId);
    }

    function setSeedPrivacy(uint256 seedId, bool isPrivate) external whenNotPaused nonReentrant onlySeedOwner(seedId) {
        seeds[msg.sender][seedId].isPrivate = isPrivate;
        emit SeedPrivacyToggled(msg.sender, seedId, isPrivate);
    }

    // ---------------------------------------------------------------------
    // Read functions (safe, exact-sized arrays)
    // ---------------------------------------------------------------------

    /// @notice Returns only public seeds when caller != user.
    function getSeeds(address user, uint256 start, uint256 end) external view returns (Seed[] memory) {
        uint256 count = userSeedCount[user];
        require(start < end && end <= count, "Range error");
        require(end - start <= MAX_PAGE_SIZE, "Page size exceeded");

        // First pass: count visible
        uint256 visible = 0;
        for (uint256 i = start; i < end; i++) {
            Seed storage s = seeds[user][i];
            if (!s.exists) continue;
            if (user == msg.sender || !s.isPrivate) visible++;
        }

        Seed[] memory out = new Seed[](visible);
        if (visible == 0) return out;

        // Second pass: populate
        uint256 idx = 0;
        for (uint256 i = start; i < end; i++) {
            Seed storage s = seeds[user][i];
            if (!s.exists) continue;
            if (user == msg.sender || !s.isPrivate) {
                out[idx++] = s;
            }
        }
        return out;
    }

    function getSeed(address user, uint256 seedId) external view returns (Seed memory) {
        Seed memory s = seeds[user][seedId];
        require(s.exists, "Seed not found");
        if (user != msg.sender) require(!s.isPrivate, "Unauthorized");
        return s;
    }

    function getMySeeds(uint256 start, uint256 end) external view returns (Seed[] memory) {
        uint256 count = userSeedCount[msg.sender];
        require(start < end && end <= count, "Range error");
        require(end - start <= MAX_PAGE_SIZE, "Page size exceeded");

        // count present seeds
        uint256 visible = 0;
        for (uint256 i = start; i < end; i++) {
            if (seeds[msg.sender][i].exists) visible++;
        }

        Seed[] memory out = new Seed[](visible);
        if (visible == 0) return out;

        uint256 idx = 0;
        for (uint256 i = start; i < end; i++) {
            Seed storage s = seeds[msg.sender][i];
            if (!s.exists) continue;
            out[idx++] = s;
        }
        return out;
    }

    function seedExists(address user, uint256 seedId) external view returns (bool) {
        return seeds[user][seedId].exists;
    }

    // ---------------------------------------------------------------------
    // Utilities
    // ---------------------------------------------------------------------
    /// @dev calldata version to reduce memory copies for common checks
    function _hasPrefixCalldata(string calldata s, string memory prefix) internal pure returns (bool) {
        bytes calldata _s = bytes(s);
        bytes memory _p = bytes(prefix);
        if (_p.length > _s.length) return false;
        for (uint256 i = 0; i < _p.length; i++) {
            if (_s[i] != _p[i]) return false;
        }
        return true;
    }
}
