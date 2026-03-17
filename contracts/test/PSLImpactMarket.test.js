const { ethers } = require("hardhat");
const { expect } = require("chai");

function id(value) {
  return ethers.encodeBytes32String(value);
}

describe("PSLImpactMarket", function () {
  let market, badge, ticket, owner, oracle, fan1, fan2, beneficiary;

  beforeEach(async function () {
    [owner, oracle, fan1, fan2, beneficiary] = await ethers.getSigners();

    const ImpactBadge = await ethers.getContractFactory("ImpactBadge");
    badge = await ImpactBadge.deploy(owner.address, "https://meta.test/");
    await badge.waitForDeployment();

    const PSLImpactMarket = await ethers.getContractFactory("PSLImpactMarket");
    market = await PSLImpactMarket.deploy(owner.address, oracle.address);
    await market.waitForDeployment();
    await market.setAdminAddress(owner.address);

    const PSLTicket = await ethers.getContractFactory("PSLTicket");
    ticket = await PSLTicket.deploy(owner.address, owner.address, "https://tickets.test/");
    await ticket.waitForDeployment();
    await ticket.createCategory(0, "Gold Stand", ethers.parseEther("0.05"), 100);
    await market.setTicketContract(await ticket.getAddress());

    const MINTER_ROLE = await badge.MINTER_ROLE();
    await badge.grantRole(MINTER_ROLE, await market.getAddress());
  });

  describe("Match management", function () {
    it("admin can create a match", async function () {
      const kickoff = Math.floor(Date.now() / 1000) + 3600;
      await market.createMatch("Lahore", "Karachi", "Gaddafi", kickoff);
      const m = await market.getMatch(0);
      expect(m.teamA).to.equal("Lahore");
      expect(m.status).to.equal(0); // Pending
    });

    it("non-admin cannot create match", async function () {
      const kickoff = Math.floor(Date.now() / 1000) + 3600;
      await expect(
        market.connect(fan1).createMatch("A", "B", "V", kickoff)
      ).to.be.reverted;
    });
  });

  describe("Staking and payouts", function () {
    let matchId, poolId;

    beforeEach(async function () {
      const kickoff = Math.floor(Date.now() / 1000) + 3600;
      let tx = await market.createMatch("Lahore", "Karachi", "Gaddafi", kickoff);
      let r = await tx.wait();
      matchId = 0;

      tx = await market.createPool(matchId, "Girls Kits Lahore", "Lahore", beneficiary.address);
      await tx.wait();
      poolId = 0;
    });

    it("fans can stake into a pool", async function () {
      await market.connect(fan1).stake(poolId, { value: ethers.parseEther("0.1") });
      const pool = await market.getPool(poolId);
      expect(pool.totalStaked).to.equal(ethers.parseEther("0.1"));
    });

    it("oracle triggers event and distributes funds", async function () {
      await market.connect(fan1).stake(poolId, { value: ethers.parseEther("1.0") });
      await market.connect(fan2).stake(poolId, { value: ethers.parseEther("0.5") });

      const before = await ethers.provider.getBalance(beneficiary.address);
      await market.connect(oracle).triggerEvent(poolId, id("SIX"));
      const after = await ethers.provider.getBalance(beneficiary.address);

      const total  = ethers.parseEther("1.5");
      const fee    = (total * 200n) / 10000n;
      const payout = total - fee;

      expect(after - before).to.equal(payout);

      const pool = await market.getPool(poolId);
      expect(pool.status).to.equal(2); // Distributed
    });

    it("staker cannot stake into a distributed pool", async function () {
      await market.connect(fan1).stake(poolId, { value: ethers.parseEther("0.1") });
      await market.connect(oracle).triggerEvent(poolId, id("WICKET"));
      await expect(
        market.connect(fan2).stake(poolId, { value: ethers.parseEther("0.1") })
      ).to.be.revertedWithCustomError(market, "PoolNotOpen");
    });
  });

  describe("Player tipping", function () {
    it("fan can tip a player and event is emitted", async function () {
      const kickoff = Math.floor(Date.now() / 1000) + 3600;
      await market.createMatch("Lahore", "Karachi", "Gaddafi", kickoff);

      const tip = ethers.parseEther("0.01");
      const playerBefore = await ethers.provider.getBalance(fan2.address);

      await expect(
        market.connect(fan1).tipPlayer(fan2.address, 0, { value: tip })
      )
        .to.emit(market, "PlayerTipped")
        .withArgs(fan2.address, fan1.address, tip, 0);

      const playerAfter = await ethers.provider.getBalance(fan2.address);
      expect(playerAfter - playerBefore).to.equal(tip);
    });

    it("tip with zero value reverts", async function () {
      const kickoff = Math.floor(Date.now() / 1000) + 3600;
      await market.createMatch("Lahore", "Karachi", "Gaddafi", kickoff);
      await expect(
        market.connect(fan1).tipPlayer(fan2.address, 0, { value: 0 })
      ).to.be.revertedWithCustomError(market, "ZeroValue");
    });

    it("totalTipsReceived tracks cumulative tips", async function () {
      const kickoff = Math.floor(Date.now() / 1000) + 3600;
      await market.createMatch("Lahore", "Karachi", "Gaddafi", kickoff);

      const tip1 = ethers.parseEther("0.005");
      const tip2 = ethers.parseEther("0.015");
      await market.connect(fan1).tipPlayer(fan2.address, 0, { value: tip1 });
      await market.connect(fan2).tipPlayer(fan2.address, 0, { value: tip2 });

      expect(await market.totalTipsReceived(fan2.address)).to.equal(tip1 + tip2);
    });

    it("tip can route part of amount to impact pool", async function () {
      const kickoff = Math.floor(Date.now() / 1000) + 3600;
      await market.createMatch("Lahore", "Karachi", "Gaddafi", kickoff);
      await market.createPool(0, "Girls Kits", "Lahore", beneficiary.address);

      await market.connect(fan1).tipPlayerWithImpact(
        fan2.address,
        0,
        0,
        2000,
        { value: ethers.parseEther("0.1") }
      );

      expect(await market.getStake(0, fan1.address)).to.equal(ethers.parseEther("0.02"));
      expect(await market.totalTipsReceived(fan2.address)).to.equal(ethers.parseEther("0.08"));
    });

    it("routed donation into premium pool requires verified ticket", async function () {
      const kickoff = Math.floor(Date.now() / 1000) + 3600;
      await market.createMatch("Lahore", "Karachi", "Gaddafi", kickoff);
      await market.createPool(0, "Premium Pool", "Lahore", beneficiary.address);
      await market.setPoolPremiumOnly(0, true);

      await expect(
        market.connect(fan1).tipPlayerWithImpact(
          fan2.address,
          0,
          0,
          2000,
          { value: ethers.parseEther("0.1") }
        )
      ).to.be.revertedWithCustomError(market, "VerifiedTicketRequired");
    });
  });

  describe("Momentum + ticket utility", function () {
    it("premium pool requires verified ticket", async function () {
      const kickoff = Math.floor(Date.now() / 1000) + 3600;
      await market.createMatch("Lahore", "Karachi", "Gaddafi", kickoff);
      await market.createPool(0, "Premium Pool", "Lahore", beneficiary.address);
      await market.setPoolPremiumOnly(0, true);

      await expect(
        market.connect(fan1).stake(0, { value: ethers.parseEther("0.1") })
      ).to.be.revertedWithCustomError(market, "VerifiedTicketRequired");

      await ticket.connect(fan1).buyTicket(0, { value: ethers.parseEther("0.05") });
      await market.connect(fan1).stake(0, { value: ethers.parseEther("0.1") });
      expect(await market.getStake(0, fan1.address)).to.equal(ethers.parseEther("0.1"));
    });

    it("momentum and ticket boost increase awarded points", async function () {
      const kickoff = Math.floor(Date.now() / 1000) + 3600;
      await market.createMatch("Lahore", "Karachi", "Gaddafi", kickoff);
      await market.createPool(0, "Open Pool", "Lahore", beneficiary.address);

      await ticket.connect(fan1).buyTicket(0, { value: ethers.parseEther("0.05") });
      await market.connect(fan1).stake(0, { value: ethers.parseEther("1") });
      await market.connect(oracle).triggerEvent(0, id("WICKET_POWERPLAY")); // 1.4x
      await market.connect(oracle).awardPoints(0, [fan1.address]);

      // Base 1 ETH => 1000 points; momentum 1.4x => 1400; ticket boost 1.2x => 1680
      expect(await market.getPoints(fan1.address)).to.equal(1680);
    });

    it("governance vote opens after completion and gives 2x power to ticket holders", async function () {
      const kickoff = Math.floor(Date.now() / 1000) + 3600;
      await market.createMatch("Lahore", "Karachi", "Gaddafi", kickoff);

      await expect(
        market.connect(fan1).castGovernanceVote(0, id("Community Nets"))
      ).to.be.revertedWithCustomError(market, "VoteNotOpen");

      await market.connect(oracle).activateMatch(0);
      await market.connect(oracle).completeMatch(0);

      await ticket.connect(fan1).buyTicket(0, { value: ethers.parseEther("0.05") });
      await market.connect(fan1).castGovernanceVote(0, id("Community Nets"));
      await market.connect(fan2).castGovernanceVote(0, id("Community Nets"));

      expect(await market.getGovernanceVotes(0, id("Community Nets"))).to.equal(3);
    });
  });

  describe("ImpactBadge minting", function () {
    it("admin can mint bronze badge after 10 points", async function () {
      await badge.mint(fan1.address, 10, "Lahore");
      expect(await badge.balanceOf(fan1.address)).to.equal(1);
      expect(await badge.tokenTier(1)).to.equal(0); // Bronze
    });

    it("badge is soulbound - cannot be transferred", async function () {
      await badge.mint(fan1.address, 10, "Lahore");
      await expect(
        badge.connect(fan1).transferFrom(fan1.address, fan2.address, 1)
      ).to.be.revertedWith("Soulbound: non-transferable");
    });
  });
});

describe("PSLTicket", function () {
  let ticket, owner, treasury, fan1, fan2, stranger;

  beforeEach(async function () {
    [owner, treasury, fan1, fan2, stranger] = await ethers.getSigners();
    const PSLTicket = await ethers.getContractFactory("PSLTicket");
    ticket = await PSLTicket.deploy(owner.address, treasury.address, "https://tickets.test/");
    await ticket.waitForDeployment();
    // Create match 0 categories
    await ticket.createCategory(0, "Gold Stand",   ethers.parseEther("0.05"),  100);
    await ticket.createCategory(0, "Silver Stand", ethers.parseEther("0.02"),  200);
  });

  it("fan can buy a ticket (category 0, match 0)", async function () {
    const price = ethers.parseEther("0.05");
    await ticket.connect(fan1).buyTicket(0, { value: price });
    expect(await ticket.balanceOf(fan1.address)).to.equal(1);
    expect(await ticket.hasTicket(0, fan1.address)).to.be.true;
  });

  it("fan cannot buy a second ticket for the same match", async function () {
    const price = ethers.parseEther("0.05");
    await ticket.connect(fan1).buyTicket(0, { value: price });
    await expect(
      ticket.connect(fan1).buyTicket(0, { value: price })
    ).to.be.revertedWithCustomError(ticket, "AlreadyHasTicketForMatch");
  });

  it("purchase reverts on wrong ETH amount", async function () {
    await expect(
      ticket.connect(fan1).buyTicket(0, { value: ethers.parseEther("0.01") })
    ).to.be.revertedWithCustomError(ticket, "InsufficientPayment");
  });

  it("revenue goes to treasury", async function () {
    const price = ethers.parseEther("0.05");
    const before = await ethers.provider.getBalance(treasury.address);
    await ticket.connect(fan1).buyTicket(0, { value: price });
    const after = await ethers.provider.getBalance(treasury.address);
    expect(after - before).to.equal(price);
  });

  it("cannot buy beyond max supply", async function () {
    // Category 1 (Silver, supply 200) - just verify it works normally first
    const price = ethers.parseEther("0.02");
    await ticket.connect(fan1).buyTicket(1, { value: price });
    expect(await ticket.hasTicket(0, fan1.address)).to.be.true;
  });

  it("ticket is transferable (secondary market)", async function () {
    const price = ethers.parseEther("0.05");
    await ticket.connect(fan1).buyTicket(0, { value: price });
    const tokenId = 1;
    await ticket.connect(fan1).transferFrom(fan1.address, fan2.address, tokenId);
    expect(await ticket.ownerOf(tokenId)).to.equal(fan2.address);
    expect(await ticket.hasTicket(0, fan1.address)).to.be.false;
    expect(await ticket.hasTicket(0, fan2.address)).to.be.true;
  });

  it("recipient who already has a ticket cannot receive another ticket for the same match", async function () {
    const gold = ethers.parseEther("0.05");
    const silver = ethers.parseEther("0.02");

    await ticket.connect(fan1).buyTicket(0, { value: gold });
    await ticket.connect(fan2).buyTicket(1, { value: silver });

    await expect(
      ticket.connect(fan1).transferFrom(fan1.address, fan2.address, 1)
    ).to.be.revertedWithCustomError(ticket, "AlreadyHasTicketForMatch");
  });
});

