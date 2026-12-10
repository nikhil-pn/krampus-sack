// Deploy KrampusSack to Sepolia against the public cUSDTMock and fund its prize treasury.
// Run: DEPLOYER_PRIVATE_KEY=... npx hardhat run scripts/deploy.ts --network sepolia
import { ethers, network } from "hardhat";
import fs from "fs";

const CUSDT = "0x4E7B06D78965594eB5EF5414c357ca21E1554491"; // cUSDTMock (ERC-7984 wrapper, 6 decimals)
const USDT = "0xa7dA08FafDC9097Cc0E7D4f113A61e31d7e8e9b0"; // USDTMock (public mint)
const TREASURY = 1_000_000n * 1_000_000n; // 1,000,000 test cUSDT

async function main() {
  const [me] = await ethers.getSigners();
  console.log(`network ${network.name} deployer ${me.address}`);
  const sack = await (await ethers.getContractFactory("KrampusSack")).deploy(CUSDT);
  await sack.waitForDeployment();
  const addr = await sack.getAddress();
  const tx = sack.deploymentTransaction()!;
  const rc = await tx.wait();
  console.log(`KrampusSack ${addr} (block ${rc!.blockNumber}, tx ${tx.hash})`);

  const usdt = new ethers.Contract(USDT, ["function mint(address,uint256)", "function approve(address,uint256) returns (bool)"], me);
  const cusdt = new ethers.Contract(CUSDT, ["function wrap(address,uint256)"], me);
  await (await usdt.mint(me.address, TREASURY)).wait();
  await (await usdt.approve(CUSDT, TREASURY)).wait();
  const w = await (await cusdt.wrap(addr, TREASURY)).wait();
  console.log(`treasury funded with ${TREASURY / 1_000_000n} cUSDT (tx ${w!.hash})`);

  const out = { network: network.name, chainId: Number(network.config.chainId), KrampusSack: addr, deployBlock: rc!.blockNumber, deployTx: tx.hash, cUSDT: CUSDT, USDT, treasuryTx: w!.hash, deployedAt: new Date().toISOString() };
  fs.writeFileSync(`deployments-public/${network.name}.json`, JSON.stringify(out, null, 2) + "\n");
  console.log(out);
}
main().catch((e) => { console.error(e); process.exit(1); });
