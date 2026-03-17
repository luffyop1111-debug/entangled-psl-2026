// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

interface IPLSTicket {
    function hasTicket(uint256 matchId, address fan) external view returns (bool);
}

/**
 * @title PSLImpactMarket
 * @notice Core contract for the PSL Impact Market dApp.
 *         Fans stake into cricket impact pools tied to PSL matches.
 *         Verified match events unlock payouts to impact clubs/NGOs.
 *         Contributors earn on-chain points redeemable for badge NFTs.
 */
contract PSLImpactMarket is AccessControl, ReentrancyGuard {
    bytes32 public constant ORACLE_ROLE = keccak256("ORACLE_ROLE");
    uint256 public constant BPS_DENOM = 10_000;

    error KickoffNotInFuture();
    error MatchNotPending();
    error MatchNotActive();
    error CannotCancelMatch();
    error MatchEnded();
    error MatchAlreadyCancelled();
    error ZeroAddress();
    error BoostTooLow();
    error BoostTooHigh();
    error MultiplierTooLow();
    error MultiplierTooHigh();
    error PoolNotOpen();
    error MatchUnavailable();
    error ZeroValue();
    error VerifiedTicketRequired();
    error EmptyPool();
    error FeeTransferFailed();
    error PayoutFailed();
    error CannotRefund();
    error MatchNotCancelled();
    error NotRefunded();
    error NothingToRefund();
    error RefundFailed();
    error InvalidPlayer();
    error InvalidRouteBps();
    error PoolMatchMismatch();
    error VoteNotOpen();
    error AlreadyVoted();
    error OptionRequired();

    // ─── Enums ───────────────────────────────────────────────────────────────

    enum MatchStatus { Pending, Active, Completed, Cancelled }
    enum PoolStatus  { Open, Triggered, Distributed, Refunded }

    // ─── Structs ─────────────────────────────────────────────────────────────

    struct Match {
        string  teamA;
        string  teamB;
        string  venue;
        uint256 kickoff;      // unix timestamp
        MatchStatus status;
    }

    struct ImpactPool {
        uint256 matchId;
        string  name;         // e.g. "Girls Cricket Kits – Lahore"
        string  city;
        address payable beneficiary;
        uint256 totalStaked;
        PoolStatus status;
        address impactBadgeContract; // optional badge NFT address
    }

    struct Stake {
        uint256 amount;
        bool    rewarded;
    }

    // ─── State ───────────────────────────────────────────────────────────────

    uint256 public matchCount;
    uint256 public poolCount;

    // 2 % platform fee goes to contract owner, rest to beneficiary
    uint256 public constant FEE_BPS = 200;

    // Ticket utility and momentum config
    address public ticketContract;
    uint256 public ticketBoostBps = 12_000; // +20% points boost for verified ticket holders

    // poolId => ticket gating on/off
    mapping(uint256 => bool) public poolPremiumOnly;

    // matchId => live multiplier in BPS (10000 = 1.0x)
    mapping(uint256 => uint256) public matchMomentumBps;

    // keccak256(eventType) => multiplier in BPS
    mapping(bytes32 => uint256) public eventTypeMultiplierBps;

    // Post-match governance
    mapping(uint256 => mapping(address => bool)) public hasVoted;
    mapping(uint256 => mapping(bytes32 => uint256)) private _governanceVotes;

    mapping(uint256 => Match)      public matches;
    mapping(uint256 => ImpactPool) public pools;

    // poolId => staker => Stake
    mapping(uint256 => mapping(address => Stake)) public stakes;

    // staker => cumulative impact points
    mapping(address => uint256) public impactPoints;

    // ─── Events ──────────────────────────────────────────────────────────────

    event MatchCreated(uint256 indexed matchId, string teamA, string teamB, uint256 kickoff);
    event PoolCreated(uint256 indexed poolId, uint256 indexed matchId, string name, address beneficiary);
    event Staked(uint256 indexed poolId, address indexed staker, uint256 amount);
    event PoolTriggered(uint256 indexed poolId, bytes32 eventType, uint256 timestamp);
    event PayoutDistributed(uint256 indexed poolId, address beneficiary, uint256 amount, uint256 fee);
    event PoolRefunded(uint256 indexed poolId);
    event MatchCompleted(uint256 indexed matchId);
    event MatchCancelled(uint256 indexed matchId);
    event MomentumUpdated(uint256 indexed matchId, bytes32 eventType, uint256 multiplierBps);
    event EventTypeMultiplierSet(bytes32 eventType, uint256 multiplierBps);
    event PoolPremiumUpdated(uint256 indexed poolId, bool premiumOnly);
    event TicketContractUpdated(address indexed ticketContract);
    event TicketBoostUpdated(uint256 ticketBoostBps);
    event TipRoutedToImpact(uint256 indexed poolId, address indexed fan, uint256 amount);
    event GovernanceVoteCast(uint256 indexed matchId, address indexed voter, bytes32 option, uint256 votingPower);

    // ─── Constructor ─────────────────────────────────────────────────────────

    constructor(address admin, address oracle) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(ORACLE_ROLE, oracle);
        adminAddress = admin;

        // Preset PSL-native momentum multipliers
        eventTypeMultiplierBps[bytes32("WICKET_POWERPLAY")] = 14_000; // 1.4x
        eventTypeMultiplierBps[bytes32("SIX_DEATH")]        = 18_000; // 1.8x
        eventTypeMultiplierBps[bytes32("SUPER_OVER")]       = 22_000; // 2.2x
    }

    function _hasVerifiedTicket(uint256 matchId, address fan) internal view returns (bool) {
        if (ticketContract == address(0)) return false;
        return IPLSTicket(ticketContract).hasTicket(matchId, fan);
    }

    // ─── Admin: Matches ──────────────────────────────────────────────────────

    function createMatch(
        string calldata teamA,
        string calldata teamB,
        string calldata venue,
        uint256 kickoff
    ) external onlyRole(DEFAULT_ADMIN_ROLE) returns (uint256 matchId) {
        if (kickoff <= block.timestamp) revert KickoffNotInFuture();
        matchId = matchCount++;
        matches[matchId] = Match({
            teamA:   teamA,
            teamB:   teamB,
            venue:   venue,
            kickoff: kickoff,
            status:  MatchStatus.Pending
        });
        emit MatchCreated(matchId, teamA, teamB, kickoff);
    }

    function activateMatch(uint256 matchId) external onlyRole(ORACLE_ROLE) {
        if (matches[matchId].status != MatchStatus.Pending) revert MatchNotPending();
        matches[matchId].status = MatchStatus.Active;
    }

    function completeMatch(uint256 matchId) external onlyRole(ORACLE_ROLE) {
        if (matches[matchId].status != MatchStatus.Active) revert MatchNotActive();
        matches[matchId].status = MatchStatus.Completed;
        emit MatchCompleted(matchId);
    }

    function cancelMatch(uint256 matchId) external onlyRole(DEFAULT_ADMIN_ROLE) {
        MatchStatus s = matches[matchId].status;
        if (!(s == MatchStatus.Pending || s == MatchStatus.Active)) revert CannotCancelMatch();
        matches[matchId].status = MatchStatus.Cancelled;
        emit MatchCancelled(matchId);
    }

    // ─── Admin: Pools ────────────────────────────────────────────────────────

    function createPool(
        uint256 matchId,
        string  calldata name,
        string  calldata city,
        address payable  beneficiary
    ) external onlyRole(DEFAULT_ADMIN_ROLE) returns (uint256 poolId) {
        if (matches[matchId].status == MatchStatus.Completed) revert MatchEnded();
        if (matches[matchId].status == MatchStatus.Cancelled) revert MatchAlreadyCancelled();
        if (beneficiary == address(0)) revert ZeroAddress();

        poolId = poolCount++;
        pools[poolId] = ImpactPool({
            matchId:             matchId,
            name:                name,
            city:                city,
            beneficiary:         beneficiary,
            totalStaked:         0,
            status:              PoolStatus.Open,
            impactBadgeContract: address(0)
        });
        emit PoolCreated(poolId, matchId, name, beneficiary);
    }

    function setPoolBadgeContract(uint256 poolId, address badgeContract)
        external onlyRole(DEFAULT_ADMIN_ROLE)
    {
        pools[poolId].impactBadgeContract = badgeContract;
    }

    function setTicketContract(address ticketAddr)
        external
        onlyRole(DEFAULT_ADMIN_ROLE)
    {
        ticketContract = ticketAddr;
        emit TicketContractUpdated(ticketAddr);
    }

    function setTicketBoostBps(uint256 boostBps)
        external
        onlyRole(DEFAULT_ADMIN_ROLE)
    {
        if (boostBps < BPS_DENOM) revert BoostTooLow();
        if (boostBps > 30_000) revert BoostTooHigh();
        ticketBoostBps = boostBps;
        emit TicketBoostUpdated(boostBps);
    }

    function setPoolPremiumOnly(uint256 poolId, bool premiumOnly)
        external
        onlyRole(DEFAULT_ADMIN_ROLE)
    {
        poolPremiumOnly[poolId] = premiumOnly;
        emit PoolPremiumUpdated(poolId, premiumOnly);
    }

    function setEventTypeMultiplier(bytes32 eventType, uint256 multiplierBps)
        external
        onlyRole(DEFAULT_ADMIN_ROLE)
    {
        if (multiplierBps < BPS_DENOM) revert MultiplierTooLow();
        if (multiplierBps > 30_000) revert MultiplierTooHigh();
        eventTypeMultiplierBps[eventType] = multiplierBps;
        emit EventTypeMultiplierSet(eventType, multiplierBps);
    }

    // ─── Fan: Staking ────────────────────────────────────────────────────────

    function stake(uint256 poolId) external payable nonReentrant {
        ImpactPool storage pool = pools[poolId];
        if (pool.status != PoolStatus.Open) revert PoolNotOpen();
        Match storage m = matches[pool.matchId];
        if (!(m.status == MatchStatus.Pending || m.status == MatchStatus.Active)) revert MatchUnavailable();
        if (msg.value == 0) revert ZeroValue();
        if (poolPremiumOnly[poolId]) {
            if (!_hasVerifiedTicket(pool.matchId, msg.sender)) revert VerifiedTicketRequired();
        }

        stakes[poolId][msg.sender].amount += msg.value;
        pool.totalStaked += msg.value;

        emit Staked(poolId, msg.sender, msg.value);
    }

    // ─── Oracle: Trigger Event → Payout ──────────────────────────────────────

    /**
     * @notice Called by oracle when a verified match event occurs.
     *         Distributes pool funds minus fee to the beneficiary.
     * @param poolId    The impact pool to trigger
     * @param eventType Human-readable label e.g. "SIX", "WICKET", "FIFTY"
     */
    function triggerEvent(uint256 poolId, bytes32 eventType)
        external
        nonReentrant
        onlyRole(ORACLE_ROLE)
    {
        ImpactPool storage pool = pools[poolId];
        if (pool.status != PoolStatus.Open) revert PoolNotOpen();
        if (pool.totalStaked == 0) revert EmptyPool();

        uint256 liveMultiplier = eventTypeMultiplierBps[eventType];
        if (liveMultiplier == 0) liveMultiplier = BPS_DENOM;
        matchMomentumBps[pool.matchId] = liveMultiplier;
        emit MomentumUpdated(pool.matchId, eventType, liveMultiplier);

        pool.status = PoolStatus.Triggered;
        emit PoolTriggered(poolId, eventType, block.timestamp);

        _distribute(poolId);
    }

    // ─── Admin: Bulk trigger (convenience for demo) ───────────────────────────

    function triggerMultiple(uint256[] calldata poolIds, bytes32 eventType)
        external
        onlyRole(ORACLE_ROLE)
    {
        for (uint256 i = 0; i < poolIds.length; i++) {
            ImpactPool storage pool = pools[poolIds[i]];
            if (pool.status == PoolStatus.Open && pool.totalStaked > 0) {
                pool.status = PoolStatus.Triggered;
                emit PoolTriggered(poolIds[i], eventType, block.timestamp);
                _distribute(poolIds[i]);
            }
        }
    }

    function triggerEventWithMomentum(
        uint256 poolId,
        bytes32 eventType,
        uint256 multiplierBps
    ) external nonReentrant onlyRole(ORACLE_ROLE) {
        if (multiplierBps < BPS_DENOM) revert MultiplierTooLow();
        if (multiplierBps > 30_000) revert MultiplierTooHigh();

        ImpactPool storage pool = pools[poolId];
        if (pool.status != PoolStatus.Open) revert PoolNotOpen();
        if (pool.totalStaked == 0) revert EmptyPool();

        matchMomentumBps[pool.matchId] = multiplierBps;
        emit MomentumUpdated(pool.matchId, eventType, multiplierBps);

        pool.status = PoolStatus.Triggered;
        emit PoolTriggered(poolId, eventType, block.timestamp);

        _distribute(poolId);
    }

    // ─── Internal: Distribution ──────────────────────────────────────────────

    function _distribute(uint256 poolId) internal {
        ImpactPool storage pool = pools[poolId];
        uint256 total   = pool.totalStaked;
        uint256 fee     = (total * FEE_BPS) / 10_000;
        uint256 payout  = total - fee;

        pool.status      = PoolStatus.Distributed;
        pool.totalStaked = 0;

        // Transfer fee to admin (DEFAULT_ADMIN_ROLE holder is set in constructor)
        address admin = _getAdmin();
        if (admin != address(0) && fee > 0) {
            (bool feeOk,) = payable(admin).call{value: fee}("");
            if (!feeOk) revert FeeTransferFailed();
        }

        (bool ok,) = pool.beneficiary.call{value: payout}("");
        if (!ok) revert PayoutFailed();

        emit PayoutDistributed(poolId, pool.beneficiary, payout, fee);
    }

    /**
     * @dev Returns the first member with DEFAULT_ADMIN_ROLE.
     *      We store it simply as a public variable for gas efficiency.
     */
    address public adminAddress;

    function _getAdmin() internal view returns (address) {
        return adminAddress;
    }

    function setAdminAddress(address addr) external onlyRole(DEFAULT_ADMIN_ROLE) {
        adminAddress = addr;
    }

    // ─── Refund (cancelled match) ─────────────────────────────────────────────

    function refundPool(uint256 poolId) external onlyRole(DEFAULT_ADMIN_ROLE) nonReentrant {
        ImpactPool storage pool = pools[poolId];
        if (pool.status != PoolStatus.Open) revert CannotRefund();
        Match storage m = matches[pool.matchId];
        if (m.status != MatchStatus.Cancelled) revert MatchNotCancelled();
        pool.status = PoolStatus.Refunded;
        emit PoolRefunded(poolId);
    }

    /**
     * @notice Staker can pull their own refund after pool is marked Refunded.
     */
    function claimRefund(uint256 poolId) external nonReentrant {
        if (pools[poolId].status != PoolStatus.Refunded) revert NotRefunded();
        uint256 amount = stakes[poolId][msg.sender].amount;
        if (amount == 0) revert NothingToRefund();
        stakes[poolId][msg.sender].amount = 0;
        (bool ok,) = payable(msg.sender).call{value: amount}("");
        if (!ok) revert RefundFailed();
    }

    // ─── Impact Points ───────────────────────────────────────────────────────

    /**
     * @notice Oracle awards impact points to a list of stakers after a pool pays out.
     *         1 point per 0.001 ETH staked (scaled by 1e15).
     */
    function awardPoints(uint256 poolId, address[] calldata stakers)
        external
        onlyRole(ORACLE_ROLE)
    {
        uint256 matchId = pools[poolId].matchId;
        uint256 momentum = matchMomentumBps[matchId];
        if (momentum == 0) momentum = BPS_DENOM;

        for (uint256 i = 0; i < stakers.length; i++) {
            uint256 stakeAmt = stakes[poolId][stakers[i]].amount;
            if (stakeAmt > 0 && !stakes[poolId][stakers[i]].rewarded) {
                stakes[poolId][stakers[i]].rewarded = true;
                // 1 point per 0.001 ETH (1e15 wei)
                uint256 pts = stakeAmt / 1e15;
                if (pts > 0) {
                    pts = (pts * momentum) / BPS_DENOM;
                    if (_hasVerifiedTicket(matchId, stakers[i])) {
                        pts = (pts * ticketBoostBps) / BPS_DENOM;
                    }
                    impactPoints[stakers[i]] += pts;
                }
            }
        }
    }

    // ─── Views ───────────────────────────────────────────────────────────────

    function getMatch(uint256 matchId) external view returns (Match memory) {
        return matches[matchId];
    }

    function getPool(uint256 poolId) external view returns (ImpactPool memory) {
        return pools[poolId];
    }

    function getStake(uint256 poolId, address staker) external view returns (uint256) {
        return stakes[poolId][staker].amount;
    }

    function getPoints(address staker) external view returns (uint256) {
        return impactPoints[staker];
    }

    // ─── Player Micro-Tips ────────────────────────────────────────────────────

    mapping(address => uint256) public totalTipsReceived;

    event PlayerTipped(
        address indexed player,
        address indexed fan,
        uint256 amount,
        uint256 matchId
    );

    /**
     * @notice Any fan can send a micro-tip directly to a PSL player's wallet.
     *         No intermediary. Instant settlement on WireFluid.
     * @param player  The player's WireFluid wallet address
     * @param matchId The match this tip is associated with (for attribution)
     */
    function tipPlayer(address payable player, uint256 matchId)
        external
        payable
        nonReentrant
    {
        if (msg.value == 0) revert ZeroValue();
        if (player == address(0)) revert InvalidPlayer();

        totalTipsReceived[player] += msg.value;

        (bool ok,) = player.call{value: msg.value}("");
        if (!ok) revert PayoutFailed();

        emit PlayerTipped(player, msg.sender, msg.value, matchId);
    }

    /**
     * @notice Route part of a tip into an impact pool while paying the player instantly.
     * @param impactBps 0..10000 of tip routed to pool
     */
    function tipPlayerWithImpact(
        address payable player,
        uint256 matchId,
        uint256 poolId,
        uint256 impactBps
    ) external payable nonReentrant {
        if (msg.value == 0) revert ZeroValue();
        if (player == address(0)) revert InvalidPlayer();
        if (impactBps > BPS_DENOM) revert InvalidRouteBps();

        uint256 impactAmount = (msg.value * impactBps) / BPS_DENOM;
        uint256 playerAmount = msg.value - impactAmount;

        if (impactAmount > 0) {
            ImpactPool storage pool = pools[poolId];
            if (pool.matchId != matchId) revert PoolMatchMismatch();
            if (pool.status != PoolStatus.Open) revert PoolNotOpen();
            if (poolPremiumOnly[poolId] && !_hasVerifiedTicket(pool.matchId, msg.sender)) {
                revert VerifiedTicketRequired();
            }

            stakes[poolId][msg.sender].amount += impactAmount;
            pool.totalStaked += impactAmount;
            emit Staked(poolId, msg.sender, impactAmount);
            emit TipRoutedToImpact(poolId, msg.sender, impactAmount);
        }

        totalTipsReceived[player] += playerAmount;

        (bool ok,) = player.call{value: playerAmount}("");
        if (!ok) revert PayoutFailed();

        emit PlayerTipped(player, msg.sender, playerAmount, matchId);
    }

    function castGovernanceVote(uint256 matchId, bytes32 option)
        external
    {
        if (matches[matchId].status != MatchStatus.Completed) revert VoteNotOpen();
        if (hasVoted[matchId][msg.sender]) revert AlreadyVoted();
        if (option == bytes32(0)) revert OptionRequired();

        uint256 power = _hasVerifiedTicket(matchId, msg.sender) ? 2 : 1;

        hasVoted[matchId][msg.sender] = true;
        _governanceVotes[matchId][option] += power;

        emit GovernanceVoteCast(matchId, msg.sender, option, power);
    }

    function getGovernanceVotes(uint256 matchId, bytes32 option)
        external
        view
        returns (uint256)
    {
        return _governanceVotes[matchId][option];
    }

    // ─── Fallback ────────────────────────────────────────────────────────────

    receive() external payable {}
}
