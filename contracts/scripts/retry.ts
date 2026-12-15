// Public decryption right after the transaction that allowed it can fail on a lagging RPC node: the relayer SDK
// checks the ACL handle by handle, and a load-balanced RPC may answer from a block before the reveal. Retry.
export async function publicDecryptRetry(fhevm: any, handles: string[]) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fhevm.publicDecrypt(handles);
    } catch (e: any) {
      if (attempt >= 5) throw e;
      console.log(`  public decrypt not ready (${e?.name || "error"}), retrying in ${4 * (attempt + 1)} s`);
      await new Promise((r) => setTimeout(r, 4000 * (attempt + 1)));
    }
  }
}
