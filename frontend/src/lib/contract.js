import { ethers } from "ethers";

export function encodeId(value) {
  return ethers.encodeBytes32String(value);
}

export function decodeId(value) {
  try {
    return ethers.decodeBytes32String(value);
  } catch {
    return value;
  }
}

// ABI — only the functions we call from the frontend
export const MARKET_ABI = [
  // Read
  "function matchCount() view returns (uint256)",
  "function poolCount() view returns (uint256)",
  "function getMatch(uint256) view returns (tuple(string teamA, string teamB, string venue, uint256 kickoff, uint8 status))",
  "function getPool(uint256) view returns (tuple(uint256 matchId, string name, string city, address beneficiary, uint256 totalStaked, uint8 status, address impactBadgeContract))",
  "function getStake(uint256 poolId, address staker) view returns (uint256)",
  "function getPoints(address staker) view returns (uint256)",
  "function ticketContract() view returns (address)",
  "function poolPremiumOnly(uint256) view returns (bool)",
  "function matchMomentumBps(uint256) view returns (uint256)",
  "function hasVoted(uint256,address) view returns (bool)",
  "function getGovernanceVotes(uint256,bytes32) view returns (uint256)",
  // Write
  "function stake(uint256 poolId) payable",
  "function claimRefund(uint256 poolId)",
  // Oracle / Admin (used in oracle panel)
  "function createMatch(string,string,string,uint256) returns (uint256)",
  "function createPool(uint256,string,string,address) returns (uint256)",
  "function activateMatch(uint256)",
  "function completeMatch(uint256)",
  "function cancelMatch(uint256)",
  "function triggerEvent(uint256 poolId, bytes32 eventType)",
  "function triggerEventWithMomentum(uint256 poolId, bytes32 eventType, uint256 multiplierBps)",
  "function awardPoints(uint256 poolId, address[] stakers)",
  "function setPoolPremiumOnly(uint256 poolId, bool premiumOnly)",
  "function setTicketContract(address ticketAddr)",
  "function setTicketBoostBps(uint256 boostBps)",
  "function setEventTypeMultiplier(bytes32 eventType, uint256 multiplierBps)",
  // Fan tipping
  "function tipPlayer(address payable player, uint256 matchId) payable",
  "function tipPlayerWithImpact(address payable player, uint256 matchId, uint256 poolId, uint256 impactBps) payable",
  "function totalTipsReceived(address) view returns (uint256)",
  "function castGovernanceVote(uint256 matchId, bytes32 option)",
  // Events
  "event Staked(uint256 indexed poolId, address indexed staker, uint256 amount)",
  "event PoolTriggered(uint256 indexed poolId, bytes32 eventType, uint256 timestamp)",
  "event PayoutDistributed(uint256 indexed poolId, address beneficiary, uint256 amount, uint256 fee)",
  "event MatchCreated(uint256 indexed matchId, string teamA, string teamB, uint256 kickoff)",
  "event PlayerTipped(address indexed player, address indexed fan, uint256 amount, uint256 matchId)",
  "event MomentumUpdated(uint256 indexed matchId, bytes32 eventType, uint256 multiplierBps)",
  "event TipRoutedToImpact(uint256 indexed poolId, address indexed fan, uint256 amount)",
  "event GovernanceVoteCast(uint256 indexed matchId, address indexed voter, bytes32 option, uint256 votingPower)",
];

export const BADGE_ABI = [
  "function balanceOf(address) view returns (uint256)",
  "function holderToken(address) view returns (uint256)",
  "function tokenTier(uint256) view returns (uint8)",
  "function tokenCity(uint256) view returns (string)",
  "function mint(address to, uint256 impactPoints, string city) returns (uint256)",
];

export const TICKET_ABI = [
  "function categoryCount() view returns (uint256)",
  "function categories(uint256) view returns (tuple(uint256 matchId, string name, uint256 price, uint256 maxSupply, uint256 minted, bool active))",
  "function buyTicket(uint256 categoryId) payable returns (uint256)",
  "function hasTicket(uint256 matchId, address fan) view returns (bool)",
  "function balanceOf(address) view returns (uint256)",
  "function createCategory(uint256 matchId, string name, uint256 price, uint256 maxSupply) returns (uint256)",
  "event TicketPurchased(uint256 indexed tokenId, uint256 indexed categoryId, address indexed buyer, uint256 price)",
];

export const MARKET_ADDRESS = process.env.NEXT_PUBLIC_MARKET_ADDRESS || "";
export const BADGE_ADDRESS  = process.env.NEXT_PUBLIC_BADGE_ADDRESS  || "";
export const TICKET_ADDRESS = process.env.NEXT_PUBLIC_TICKET_ADDRESS || "";
export const FORCE_VERIFIED_TICKET = process.env.NEXT_PUBLIC_FORCE_VERIFIED_TICKET === "true";

export function getMarketContract(signerOrProvider) {
  return new ethers.Contract(MARKET_ADDRESS, MARKET_ABI, signerOrProvider);
}

export function getBadgeContract(signerOrProvider) {
  return new ethers.Contract(BADGE_ADDRESS, BADGE_ABI, signerOrProvider);
}

export function getTicketContract(signerOrProvider) {
  return new ethers.Contract(TICKET_ADDRESS, TICKET_ABI, signerOrProvider);
}

export async function getWalletSigner(walletClient) {
  const injectedProvider =
    typeof window !== "undefined" && window.ethereum
      ? window.ethereum
      : walletClient?.transport?.value && typeof walletClient.transport.value.request === "function"
        ? walletClient.transport.value
        : null;

  if (!injectedProvider) {
    throw new Error("Wallet provider not available. Reconnect MetaMask and try again.");
  }

  const provider = new ethers.BrowserProvider(injectedProvider);
  return provider.getSigner();
}

export function hasForcedVerifiedTicket() {
  return FORCE_VERIFIED_TICKET;
}

export const MATCH_STATUS = ["Pending", "Active", "Completed", "Cancelled"];
export const POOL_STATUS  = ["Open", "Triggered", "Distributed", "Refunded"];
export const BADGE_TIER   = ["Bronze", "Silver", "Gold", "Platinum"];

export const TIER_COLORS = {
  0: "text-amber-600",
  1: "text-slate-400",
  2: "text-yellow-400",
  3: "text-violet-400",
};
