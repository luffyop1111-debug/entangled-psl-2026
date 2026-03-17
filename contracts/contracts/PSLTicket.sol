// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/utils/Strings.sol";

/**
 * @title PSLTicket
 * @notice On-chain verified PSL match tickets.
 *         Solves the core problem: no Pakistani cricket fan can currently buy
 *         a tamper-proof, resale-tracked, on-chain ticket.
 *
 *         Each ticket is an ERC721 NFT tied to a match and a seat category.
 *         One ticket per fan per match. Revenue goes directly to the treasury.
 *         Built on WireFluid Network.
 */
contract PSLTicket is ERC721, AccessControl, ReentrancyGuard {
    using Strings for uint256;

    bytes32 public constant ADMIN_ROLE = keccak256("ADMIN_ROLE");

    error ZeroTreasury();
    error InvalidTreasury();
    error InvalidMaxSupply();
    error CategoryInactive();
    error SoldOut();
    error InsufficientPayment();
    error AlreadyHasTicketForMatch();
    error TreasuryTransferFailed();

    // ─── Structs ─────────────────────────────────────────────────────────────

    struct TicketCategory {
        uint256 matchId;
        string  name;       // "Gold Stand", "Silver Stand", "General"
        uint256 price;      // in wei
        uint256 maxSupply;
        uint256 minted;
        bool    active;
    }

    // ─── State ───────────────────────────────────────────────────────────────

    uint256 public categoryCount;
    uint256 private _tokenIdCounter;
    address payable public treasury;
    string  private _baseTokenURI;

    mapping(uint256 => TicketCategory)           public categories;
    mapping(uint256 => uint256)                  public tokenCategory;    // tokenId → categoryId
    mapping(uint256 => mapping(address => bool)) public matchHolders;    // matchId → fan → hasTicket

    // ─── Events ──────────────────────────────────────────────────────────────

    event TicketCategoryCreated(
        uint256 indexed categoryId,
        uint256 indexed matchId,
        string  name,
        uint256 price,
        uint256 maxSupply
    );

    event TicketPurchased(
        uint256 indexed tokenId,
        uint256 indexed categoryId,
        address indexed buyer,
        uint256 price
    );

    // ─── Constructor ─────────────────────────────────────────────────────────

    constructor(
        address         admin,
        address payable _treasury,
        string  memory  baseURI
    ) ERC721("PSL Match Ticket", "PSLT") {
        if (_treasury == address(0)) revert ZeroTreasury();
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(ADMIN_ROLE, admin);
        treasury     = _treasury;
        _baseTokenURI = baseURI;
    }

    // ─── Admin: Manage categories ─────────────────────────────────────────────

    function createCategory(
        uint256 matchId,
        string  calldata name,
        uint256 price,
        uint256 maxSupply
    ) external onlyRole(ADMIN_ROLE) returns (uint256 categoryId) {
        if (maxSupply == 0) revert InvalidMaxSupply();
        categoryId = categoryCount++;
        categories[categoryId] = TicketCategory({
            matchId:   matchId,
            name:      name,
            price:     price,
            maxSupply: maxSupply,
            minted:    0,
            active:    true
        });
        emit TicketCategoryCreated(categoryId, matchId, name, price, maxSupply);
    }

    function deactivateCategory(uint256 categoryId)
        external onlyRole(ADMIN_ROLE)
    {
        categories[categoryId].active = false;
    }

    function setTreasury(address payable newTreasury)
        external onlyRole(DEFAULT_ADMIN_ROLE)
    {
        if (newTreasury == address(0)) revert InvalidTreasury();
        treasury = newTreasury;
    }

    // ─── Fan: Buy ticket ──────────────────────────────────────────────────────

    /**
     * @notice Buy a verified on-chain ticket for a PSL match.
     *         One ticket per fan per match. Proceeds go to treasury.
     */
    function buyTicket(uint256 categoryId)
        external
        payable
        nonReentrant
        returns (uint256 tokenId)
    {
        TicketCategory storage cat = categories[categoryId];
        if (!cat.active) revert CategoryInactive();
        if (cat.minted >= cat.maxSupply) revert SoldOut();
        if (msg.value < cat.price) revert InsufficientPayment();
        if (matchHolders[cat.matchId][msg.sender]) revert AlreadyHasTicketForMatch();

        unchecked { cat.minted++; }
        tokenId = ++_tokenIdCounter;

        tokenCategory[tokenId]               = categoryId;

        _safeMint(msg.sender, tokenId);

        (bool ok,) = treasury.call{value: msg.value}("");
        if (!ok) revert TreasuryTransferFailed();

        emit TicketPurchased(tokenId, categoryId, msg.sender, msg.value);
    }

    function _update(address to, uint256 tokenId, address auth)
        internal
        override
        returns (address)
    {
        uint256 categoryId = tokenCategory[tokenId];
        uint256 matchId = categories[categoryId].matchId;
        address from = _ownerOf(tokenId);

        if (to != address(0) && matchHolders[matchId][to] && to != from) {
            revert AlreadyHasTicketForMatch();
        }

        address previousOwner = super._update(to, tokenId, auth);

        if (previousOwner != address(0)) {
            matchHolders[matchId][previousOwner] = false;
        }

        if (to != address(0)) {
            matchHolders[matchId][to] = true;
        }

        return previousOwner;
    }

    // ─── Views ────────────────────────────────────────────────────────────────

    function getCategory(uint256 categoryId)
        external view returns (TicketCategory memory)
    {
        return categories[categoryId];
    }

    function hasTicket(uint256 matchId, address fan) external view returns (bool) {
        return matchHolders[matchId][fan];
    }

    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        _requireOwned(tokenId);
        return string(abi.encodePacked(_baseTokenURI, tokenId.toString(), ".json"));
    }

    function setBaseURI(string calldata newURI)
        external onlyRole(DEFAULT_ADMIN_ROLE)
    {
        _baseTokenURI = newURI;
    }

    // ─── Interface support ────────────────────────────────────────────────────

    function supportsInterface(bytes4 interfaceId)
        public view override(ERC721, AccessControl)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
}
