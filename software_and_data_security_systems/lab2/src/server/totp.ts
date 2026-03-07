import base32Decode from "base32-decode";
import base32Encode from "base32-encode";
import crypto from "crypto";

const ISSUER = "lab2";

const PERIOD_S = 30;

const DIGITS = 8;

/**
 * https://github.com/google/google-authenticator/wiki/Key-Uri-Format
 */
const getTotpUri = (opts: { secret: string; user: string }) => {
  const label = encodeURIComponent(`${ISSUER}:${opts.user}`);
  const secret = encodeURIComponent(opts.secret);
  const issuer = encodeURIComponent(ISSUER);

  const uri = `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&period=${PERIOD_S}&digits=${DIGITS}`;
  return uri;
};

const generateSecret = () => {
  const secret = crypto.randomBytes(20).toString("hex");
  const encoded = base32Encode(Buffer.from(secret), "RFC3548", {
    padding: false,
  });
  return encoded;
};

/**
 * https://github.com/speakeasyjs/speakeasy/blob/master/index.js#L134
 */
const generateHotp = (otps: { secret: string; counter: number }) => {
  const secret = Buffer.from(base32Decode(otps.secret, "RFC3548"));

  const timeBuffer = Buffer.alloc(8);
  timeBuffer.writeBigUInt64BE(BigInt(otps.counter), 0);

  const hmac = crypto.createHmac("sha1", secret).update(timeBuffer).digest();

  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const mod = 10 ** DIGITS;
  const result = String(code % mod).padStart(DIGITS, "0");
  return result;
};

const verifyTotp = (opts: { secret: string; token: string }) => {
  const window = 1;
  for (let errorWindow = -window; errorWindow <= window; errorWindow++) {
    const counter = Math.floor(Date.now() / 1000 / PERIOD_S) + errorWindow;
    const generated = generateHotp({ secret: opts.secret, counter });
    if (generated === opts.token) {
      return true;
    }
  }
  return false;
};

export const TwoFactor = {
  getTotpUri,
  generateSecret,
  verifyTotp,
};
