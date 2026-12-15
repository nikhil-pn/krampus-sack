// The lobby keeper for v7 dares. A v7 dare is symmetric: the challenger seals where Krampus and the jackpot hide in
// the rival's sack, then waits; the rival seals the challenger's sack when accepting, and both play. So that a judge
// who opens the site alone always finds a dare to accept, this keeper:
//   1. keeps OPEN_DARES dares open from its own wallet (fresh sack, random sealed layout, waiting at round 0);
//   2. when a visitor accepts one, plays the keeper's sack against the layout the visitor sealed: it reaches until it
//      has found its jackpot and met its Krampus, aiming its bell at the leading elf (the whisper);
//   3. opens and crowns its sack, settles the duel once both sacks are open (anyone may), reveals its own sack after
//      settling so the replay can be checked, and voids a duel whose rival walked away after the 6 h window.
// The keeper sees only what any player sees: its own decrypted events, haul and whisper. Logs one line per action.
// Run: KEEPER_PRIVATE_KEY=... npx hardhat run scripts/keeper.ts --network sepolia   (OPEN_DARES=3, TICK=20)
import { ethers, fhevm, network } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";
import fs from "fs";
import { publicDecryptRetry } from "./retry";

const OPEN = Number(process.env.OPEN_DARES || "3");
const TICK = Number(process.env.TICK || "20") * 1000;
const WINDOW = 6 * 3600;
const log = (m: string) => console.log(`${new Date().toISOString()}  ${m}`);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  await fhevm.initializeCLIApi();
  const dep = JSON.parse(fs.readFileSync(`deployments-public/${network.name}.json`, "utf8"));
  const me = new ethers.Wallet(process.env.KEEPER_PRIVATE_KEY!, ethers.provider);
  const addr: string = dep.KrampusSack;
  const sack: any = await ethers.getContractAt("KrampusSack", addr, me);
  const d8 = async (h: string) => Number(await fhevm.userDecryptEuint(FhevmType.euint8, h, addr, me));
  const dBool = async (h: string) => Boolean(await fhevm.userDecryptEbool(h, addr, me));
  log(`keeper ${me.address} on ${addr}, keeping ${OPEN} dares open`);

  const myGames = async (): Promise<bigint[]> => {
    const head = await ethers.provider.getBlockNumber();
    const ids: bigint[] = [];
    for (let from = Number(dep.deployBlock); from <= head; from += 40_000) {
      const logs = await sack.queryFilter(sack.filters.GameStarted(null, me.address), from, Math.min(head, from + 39_999));
      for (const l of logs) ids.push(l.args.id as bigint);
    }
    return ids;
  };

  async function step(id: bigint): Promise<"open" | "busy" | "idle"> {
    if (!(await sack.duelOffered(id))) return "idle";
    const [rival, stateRaw] = await sack.duelInfo(id);
    const state = Number(stateRaw);
    const [, statusRaw, roundRaw, , revealed] = await sack.gameInfo(id);
    const status = Number(statusRaw);
    const round = Number(roundRaw);
    if (state === 0) return "open";
    if (state === 1 && status === 1 && round < 4) {
      const [, bellH, , whisperH, mine] = await sack.guestHandles(id);
      const seen = [];
      for (let r = 0; r < round; r++) seen.push(await d8(mine[r]));
      const jackpot = seen.includes(3);
      const krampus = seen.some((e) => e === 4 || e === 5);
      const stayed = seen.includes(6);
      const reach = !stayed && !(jackpot && krampus);
      const bell = round === 0 ? true : await dBool(bellH);
      const plan = round === 0 ? 1 + Math.floor(Math.random() * 3) : Math.max(1, Math.min(3, await d8(whisperH)));
      const enc = await fhevm.createEncryptedInput(addr, me.address).addBool(reach).add8(plan).encrypt();
      const rc = await (await sack.playRound(id, enc.handles[0], enc.handles[1], enc.inputProof)).wait();
      log(`dare #${id} vs #${rival}: round ${round + 1} ${reach ? `reach (bell ${bell ? "held" : "spent"}, aimed at elf ${plan})` : "stay"} tx ${rc.hash}`);
      return "busy";
    }
    if (status === 1 && round === 4) {
      // headroom: if the rival opens first, this open also judges the dare (~0.5M gas more than the estimate)
      const est = await sack.openSack.estimateGas(id);
      const rc = await (await sack.openSack(id, { gasLimit: est + 800_000n })).wait();
      log(`dare #${id}: openSack tx ${rc.hash}`);
      return "busy";
    }
    if (status === 2) {
      const pub = await publicDecryptRetry(fhevm, [await sack.winnerHandle(id)]);
      const seat = Number(Object.values(pub.clearValues)[0]);
      const rc = await (await sack.crown(id, seat, pub.decryptionProof)).wait();
      log(`dare #${id}: crowned, seat ${seat} tx ${rc.hash}`);
      return "busy";
    }
    if (state === 2) {
      const [, , , result] = await sack.duelInfo(id);
      const pub = await publicDecryptRetry(fhevm, [result]);
      const outcome = Number(Object.values(pub.clearValues)[0]);
      const rc = await (await sack.settleDuel(id, outcome, pub.decryptionProof)).wait();
      log(`dare #${id} vs #${rival}: settled, outcome ${outcome} tx ${rc.hash}`);
      return "busy";
    }
    if (state === 1 && status >= 2) {
      const [, rStatus, rRound, , , rStarted] = await sack.gameInfo(rival);
      const now = (await ethers.provider.getBlock("latest"))!.timestamp;
      if (Number(rStatus) === 1 && now > Number(rStarted) + WINDOW) {
        const rc = await (await sack.voidDuel(id)).wait();
        log(`dare #${id} vs #${rival}: rival stopped at round ${rRound}; voided tx ${rc.hash}`);
        return "busy";
      }
    }
    if ((state === 3 || state === 4) && status === 3 && !revealed) {
      const rc = await (await sack.revealSack(id)).wait();
      log(`dare #${id}: revealed after the duel, so anyone can replay it tx ${rc.hash}`);
      return "busy";
    }
    return "idle";
  }

  for (;;) {
    try {
      const ids = await myGames();
      let open = 0;
      for (const id of ids) {
        for (let i = 0; i < 8; i++) {
          const s = await step(id);
          if (s === "open") open++;
          if (s !== "busy") break;
        }
      }
      for (; open < OPEN; open++) {
        await (await sack.newGame()).wait();
        const id = await sack.lastGameOf(me.address);
        const trap = Math.floor(Math.random() * 4);
        const treat = (trap + 1 + Math.floor(Math.random() * 3)) % 4;
        const enc = await fhevm.createEncryptedInput(addr, me.address).add8(trap).add8(treat).encrypt();
        const rc = await (await sack.offerDuel(id, enc.handles[0], enc.handles[1], enc.inputProof)).wait();
        log(`new open dare #${id} (layout sealed, encrypted) tx ${rc.hash}`);
      }
    } catch (e: any) {
      log(`error: ${e?.shortMessage || e?.message || e}`);
    }
    await sleep(TICK);
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
