// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/utils/Strings.sol";

/**
 * @title ImpactBadge
 * @notice Soulbound-style ERC721 that the PSLImpactMarket (or admin) mints
 *         to contributors who earn enough impact points.
 *         Tokens are non-transferable after minting (soulbound).
 */
contract ImpactBadge is ERC721, AccessControl {
    using Strings for uint256;

    bytes32 public constant MINTER_ROLE = keccak256("MINTER_ROLE");

    uint256 private _tokenIdCounter;
    string  private _baseTokenURI;

    // tier thresholds (in impact points)
    uint256 public constant BRONZE_THRESHOLD  = 10;
    uint256 public constant SILVER_THRESHOLD  = 50;
    uint256 public constant GOLD_THRESHOLD    = 200;
    uint256 public constant PLATINUM_THRESHOLD = 1000;

    enum Tier { Bronze, Silver, Gold, Platinum }

    mapping(uint256 => Tier)    public tokenTier;
    mapping(address => uint256) public holderToken; // one badge per address
    mapping(uint256 => string)  public tokenCity;

    event BadgeMinted(address indexed to, uint256 tokenId, Tier tier, string city);

    constructor(address admin, string memory baseURI) ERC721("PSL Impact Badge", "PSLB") {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(MINTER_ROLE, admin);
        _baseTokenURI = baseURI;
    }

    function mint(address to, uint256 impactPoints, string calldata city)
        external
        onlyRole(MINTER_ROLE)
        returns (uint256 tokenId)
    {
        require(holderToken[to] == 0, "Already has badge");
        require(impactPoints >= BRONZE_THRESHOLD, "Not enough points");

        Tier tier = _resolveTier(impactPoints);
        tokenId = ++_tokenIdCounter;

        _safeMint(to, tokenId);
        tokenTier[tokenId]   = tier;
        tokenCity[tokenId]   = city;
        holderToken[to]      = tokenId;

        emit BadgeMinted(to, tokenId, tier, city);
    }

    function upgradeBadge(address holder, uint256 newPoints)
        external
        onlyRole(MINTER_ROLE)
    {
        uint256 tokenId = holderToken[holder];
        require(tokenId != 0, "No badge");
        Tier newTier = _resolveTier(newPoints);
        if (uint8(newTier) > uint8(tokenTier[tokenId])) {
            tokenTier[tokenId] = newTier;
        }
    }

    function _resolveTier(uint256 pts) internal pure returns (Tier) {
        if (pts >= PLATINUM_THRESHOLD) return Tier.Platinum;
        if (pts >= GOLD_THRESHOLD)     return Tier.Gold;
        if (pts >= SILVER_THRESHOLD)   return Tier.Silver;
        return Tier.Bronze;
    }

    // Soulbound: block transfers except mints
    function _update(address to, uint256 tokenId, address auth)
        internal
        override
        returns (address)
    {
        address from = _ownerOf(tokenId);
        // allow mint (from == address(0)) and burn (to == address(0))
        require(from == address(0) || to == address(0), "Soulbound: non-transferable");
        return super._update(to, tokenId, auth);
    }

    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        _requireOwned(tokenId);
        return string(abi.encodePacked(_baseTokenURI, tokenId.toString(), ".json"));
    }

    function setBaseURI(string calldata newURI) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _baseTokenURI = newURI;
    }

    function supportsInterface(bytes4 interfaceId)
        public view override(ERC721, AccessControl)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
}
