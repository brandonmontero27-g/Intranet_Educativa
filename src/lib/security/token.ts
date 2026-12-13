import {
  randomBytes,
  createHash,
  createCipheriv,
  createDecipheriv,
} from "crypto";

export function generateToken(byteLength = 32): string {
  return randomBytes(byteLength).toString("hex");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function getEmailTokenKey(): Buffer {
  const key = process.env.EMAIL_TOKEN_KEY;
  if (!key) {
    throw new Error("EMAIL_TOKEN_KEY environment variable is not set");
  }
  const keyBuffer = Buffer.from(key, "hex");
  if (keyBuffer.length !== 32) {
    throw new Error(
      "EMAIL_TOKEN_KEY must be a 64-character hex string (32 bytes)"
    );
  }
  return keyBuffer;
}

export function encryptTokenPayload(payload: string): Buffer {
  const key = getEmailTokenKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(payload, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, encrypted]);
}

export function decryptTokenPayload(encryptedData: Buffer): string {
  const key = getEmailTokenKey();
  const iv = encryptedData.subarray(0, 12);
  const authTag = encryptedData.subarray(12, 28);
  const encrypted = encryptedData.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString(
    "utf8"
  );
}
