const { ethers } = require("hardhat");

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying with account:", deployer.address);

  const balance = await ethers.provider.getBalance(deployer.address);
  console.log("Account balance:", ethers.formatEther(balance), "ETH");

  // ── Deploy ImpactBadge ──────────────────────────────────────────────────
  const ImpactBadge = await ethers.getContractFactory("ImpactBadge");
  const badge = await ImpactBadge.deploy(
    deployer.address,
    process.env.BADGE_BASE_URI || "https://pslimpact.xyz/metadata/"
  );
  await badge.waitForDeployment();
  console.log("ImpactBadge deployed to:", await badge.getAddress());

  // ── Deploy PSLImpactMarket ──────────────────────────────────────────────
  const oracle = process.env.ORACLE_ADDRESS || deployer.address;
  const PSLImpactMarket = await ethers.getContractFactory("PSLImpactMarket");
  const market = await PSLImpactMarket.deploy(deployer.address, oracle);
  await market.waitForDeployment();
  const marketAddr = await market.getAddress();
  console.log("PSLImpactMarket deployed to:", marketAddr);

  // ── Set admin address for fee collection ───────────────────────────────
  await market.setAdminAddress(deployer.address);
  console.log("Admin fee address set to:", deployer.address);

  // ── Grant MINTER_ROLE on badge to market contract ────────────────────
  const MINTER_ROLE = await badge.MINTER_ROLE();
  await badge.grantRole(MINTER_ROLE, marketAddr);
  console.log("Granted MINTER_ROLE on ImpactBadge to:", marketAddr);

  // ── Seed: create first PSL match ─────────────────────────────────────
  const kickoff = Math.floor(Date.now() / 1000) + 3600; // 1 hour from now
  const tx = await market.createMatch(
    "Lahore Qalandars",
    "Karachi Kings",
    "Gaddafi Stadium, Lahore",
    kickoff
  );
  const receipt = await tx.wait();
  console.log("Seed match created. Tx:", receipt.hash);

  // ── Deploy PSLTicket ────────────────────────────────────────────────────
  const baseURI  = process.env.TICKET_BASE_URI || "https://pslimpact.xyz/tickets/";
  const PSLTicket = await ethers.getContractFactory("PSLTicket");
  const ticket    = await PSLTicket.deploy(deployer.address, deployer.address, baseURI);
  await ticket.waitForDeployment();
  const ticketAddr = await ticket.getAddress();
  console.log("PSLTicket deployed to:", ticketAddr);

  // ── Seed: ticket categories for match 0 ─────────────────────────────────
  await (await ticket.createCategory(0, "Gold Stand",   ethers.parseEther("0.05"),  500)).wait();
  await (await ticket.createCategory(0, "Silver Stand", ethers.parseEther("0.02"), 1000)).wait();
  await (await ticket.createCategory(0, "General",      ethers.parseEther("0.005"), 5000)).wait();
  console.log("Seeded 3 ticket categories for match 0.");

  // ── Wire ticket utility + seed one premium pool ─────────────────────────
  await (await market.setTicketContract(ticketAddr)).wait();
  await (await market.setTicketBoostBps(12000)).wait();

  const poolTx = await market.createPool(
    0,
    "Premium: Powerplay Girls Academy Fund",
    "Lahore",
    deployer.address
  );
  await poolTx.wait();
  await (await market.setPoolPremiumOnly(0, true)).wait();
  console.log("Seeded premium pool #0 with verified fan gating.");

  console.log("\n── Deployment summary ──────────────────────────────────────");
  console.log("PSLImpactMarket:", marketAddr);
  console.log("ImpactBadge    :", await badge.getAddress());
  console.log("PSLTicket      :", ticketAddr);
  console.log("Network        :", (await ethers.provider.getNetwork()).name);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
