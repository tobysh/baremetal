import "server-only";
import { randomBytes, scrypt as scryptCb } from "node:crypto";
import { promisify } from "node:util";

// Kept free of Next imports so command-line scripts can hash passwords the same way the app does.

export const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number, opts: object) => Promise<Buffer>;
// New hashes: N=2^17, r=8 (128 MiB, a few hundred ms). The parameters are stored in the hash so they can be raised
// later; hashes without them (`scrypt$salt$key`) were made with N=2^15 and still verify, then are rehashed on login.
export const SCRYPT_N = 131072;
export const SCRYPT_R = 8;
export const SCRYPT_P = 1;
export const LEGACY_PARAMS = { N: 32768, r: 8, p: 1 };
export const SCRYPT_MAXMEM = 256 * 1024 * 1024;
export const scryptOpts = (p: { N: number; r: number; p: number }) => ({ ...p, maxmem: SCRYPT_MAXMEM });

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password.normalize("NFKC"), salt, 64, scryptOpts({ N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P }));
  return `scrypt$N=${SCRYPT_N},r=${SCRYPT_R},p=${SCRYPT_P}$${salt.toString("base64")}$${key.toString("base64")}`;
}
