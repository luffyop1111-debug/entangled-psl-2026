const { ethers } = require("ethers");
require("dotenv").config();

const MARKET_ABI = [
  "function matchCount() view returns (uint256)",
  "function poolCount() view returns (uint256)",
  "function getMatch(uint256) view returns (tuple(string teamA, string teamB, string venue, uint256 kickoff, uint8 status))",
  "function getPool(uint256) view returns (tuple(uint256 matchId, string name, string city, address beneficiary, uint256 totalStaked, uint8 status, address impactBadgeContract))",
  "function getStake(uint256 poolId, address staker) view returns (uint256)",
  "function activateMatch(uint256)",
  "function completeMatch(uint256)",
  "function triggerEvent(uint256 poolId, bytes32 eventType)",
  "function triggerEventWithMomentum(uint256 poolId, bytes32 eventType, uint256 multiplierBps)",
  "function awardPoints(uint256 poolId, address[] stakers)",
  "event Staked(uint256 indexed poolId, address indexed staker, uint256 amount)",
  "event PoolTriggered(uint256 indexed poolId, bytes32 eventType, uint256 timestamp)",
  "event PayoutDistributed(uint256 indexed poolId, address beneficiary, uint256 amount, uint256 fee)",
  "event MomentumUpdated(uint256 indexed matchId, bytes32 eventType, uint256 multiplierBps)",
  "event PlayerTipped(address indexed player, address indexed fan, uint256 amount, uint256 matchId)",
  "event TipRoutedToImpact(uint256 indexed poolId, address indexed fan, uint256 amount)",
];

let _provider = null;
let _signer   = null;
let _contract  = null;

function getProvider() {
  if (!_provider) {
    _provider = new ethers.JsonRpcProvider(process.env.WIREFLUID_RPC_URL || "http://127.0.0.1:8545");
  }
  return _provider;
}

function getSigner() {
  if (!_signer) {
    _signer = new ethers.Wallet(process.env.ORACLE_PRIVATE_KEY, getProvider());
  }
  return _signer;
}

function getContract(withSigner = false) {
  if (!process.env.MARKET_ADDRESS) throw new Error("MARKET_ADDRESS not set");
  if (!_contract) {
    _contract = new ethers.Contract(
      process.env.MARKET_ADDRESS,
      MARKET_ABI,
      withSigner ? getSigner() : getProvider()
    );
  }
  return withSigner
    ? _contract.connect(getSigner())
    : _contract;
}

module.exports = { getContract, getProvider, getSigner };
