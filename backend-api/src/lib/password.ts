import bcrypt from "bcryptjs";

const ROUNDS = 12;

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, ROUNDS);
}

/** bcrypt hash of a random string, used to keep "no such user" as slow as a real check. */
const DUMMY_HASH = "$2b$12$Oe2H5Uipy.SwfqkGSz0OhOt.LJ/AXsLtglVtsD/wXQWqk3yKuXfLO";

/** Spend the same bcrypt time as a real compare when the account doesn't exist. */
export async function verifyPasswordDummy(plain: string): Promise<false> {
  await bcrypt.compare(plain, DUMMY_HASH).catch(() => false);
  return false;
}

export async function verifyPassword(
  plain: string,
  hash: string,
): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}
