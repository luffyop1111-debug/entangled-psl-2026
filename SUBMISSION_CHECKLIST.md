# ENTANGLED 2026 Submission Checklist

Deadline: Thursday, March 26, 2026 at 12:00 PM

Submission email: submissions@wirefluid.com

Important: Send the final submission from the same email address used for hackathon registration.

## Required Submission Package

- [ ] Public GitHub repository link
- [ ] Working demo link
- [ ] Presentation deck or PDF
- [ ] WireFluid Testnet transaction hashes

## Project Positioning

Project: PSL Impact Platform

Core pitch:
PSL Impact Platform is a PSL-themed funding and fan-engagement dApp on WireFluid that combines verified tickets, premium fan access, cricket program funding pools, direct player donations, live oracle-triggered settlement, and on-chain proof trails.

Why it fits the judging:
- PSL-related use case
- Real-world funding impact for grassroots cricket programs
- Visible on-chain utility beyond a simple token transfer
- Multiple WireFluid transactions across ticketing, pledging, donations, and settlement

## Submission Email Contents

Subject suggestion:
ENTANGLED 2026 Submission - PSL Impact Platform

Email body should include:
- Team or builder name
- Short one-paragraph product summary
- Public GitHub repository URL
- Demo URL
- Link or attachment for the presentation
- Bullet list of all relevant WireFluid transaction hashes

## GitHub Repository

Current status:
- This project folder is not currently a git repository.
- There is no README yet.

Before submission:
- [ ] Initialize git in this folder
- [ ] Create a public GitHub repository
- [ ] Add a README with setup, architecture, and WireFluid usage
- [ ] Push frontend, oracle, and contracts code

Recommended README sections:
- Overview
- Problem
- Solution
- How PSL use case works
- WireFluid integration
- Local setup
- Demo flow
- Contract addresses
- Key transaction hashes

## Demo Link

You need a live, working dApp URL.

Minimum viable hosted demo:
- Frontend hosted publicly
- Oracle/API hosted publicly if the app depends on it
- Wallet connection working on WireFluid Testnet
- Contract addresses configured for the hosted frontend

Demo checklist:
- [ ] Homepage loads cleanly
- [ ] Match page loads
- [ ] Verified ticket flow is visible
- [ ] Funding pool contribution works
- [ ] Direct donation flow works
- [ ] Oracle/live feed degrades safely if upstream sports data is unavailable

## Presentation / PDF

Suggested slide structure:
- Slide 1: Project name and one-line pitch
- Slide 2: The real-world problem in PSL and grassroots cricket funding
- Slide 3: Product walkthrough
- Slide 4: WireFluid architecture and contract flow
- Slide 5: Verified ticketing and premium access logic
- Slide 6: Donation and funding-pool settlement flow
- Slide 7: Oracle and proof wall flow
- Slide 8: Real-world impact and why this should win
- Slide 9: Demo links, contract addresses, transaction proofs

## WireFluid Testnet Proofs

Track every important hash here and include them in the submission email and deck.

### Deployment Proofs

- [ ] Market contract deployment:
- [ ] Ticket contract deployment:
- [ ] Badge contract deployment:

### Configuration Proofs

- [ ] Ticket contract linked to market:
- [ ] Admin / treasury configured:
- [ ] Pool created:
- [ ] Match created:

### User Flow Proofs

- [ ] Ticket purchase:
- [ ] Pool pledge:
- [ ] Direct donation:
- [ ] Donation routed to impact pool:
- [ ] Oracle-triggered settlement:
- [ ] Governance vote:

### Optional Supporting Proofs

- [ ] Premium pool gating enabled:
- [ ] Momentum update event:
- [ ] Refund flow or fallback proof:

## Project-Specific Notes

Current local addresses seen in the app config:
- Market: 0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512
- Badge: 0x5FbDB2315678afecb367f032d93F642f64180aa3
- Ticket: 0x5FC8d32690cc91D4c39d9d3abcBD16989F875707

Current local pool seen on-chain:
- Pool 0: Premium: Powerplay Girls Academy Fund
- Beneficiary: 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266

These local addresses are useful for development, but submission should use actual WireFluid Testnet deployment hashes and production demo configuration.

## Highest-Priority Next Steps

1. Create the public GitHub repo and push this codebase.
2. Deploy the contracts and hosted frontend using stable WireFluid Testnet settings.
3. Record every key transaction hash as you test the full demo path.
4. Build the presentation around the PSL + grassroots impact story.
5. Rehearse a short demo that covers ticketing, donation, routing, settlement, and proof visibility.