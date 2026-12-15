// Reveal one of your own crowned games (makes its full history publicly decryptable), then replay it.
// Run: DEPLOYER_PRIVATE_KEY=<the guest's key> GAME=2 npx hardhat run scripts/reveal.ts --network sepolia
import { ethers, network } from "hardhat";
import fs from "fs";

async function main() {
  const dep = JSON.parse(fs.readFileSync(`deployments-public/${network.name}.json`, "utf8"));
  const sack: any = await ethers.getContractAt("KrampusSack", dep.KrampusSack);
  const id = BigInt(process.env.GAME || "0");
  const rc = await (await sack.revealSack(id)).wait();
  console.log(`revealSack #${id} tx ${rc.hash} gas ${rc.gasUsed}. Check it with: GAME=${id} npx hardhat run scripts/verify.ts --network sepolia`);
}
main().catch((e) => { console.error(e); process.exit(1); });
