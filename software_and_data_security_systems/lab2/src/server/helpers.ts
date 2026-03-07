import { getContext } from "@root/src/server/context";
import { Schema } from "@root/src/server/db";
import { redirect } from "@solidjs/router";
import { getCookie } from "@solidjs/start/http";
import { eq, sql } from "drizzle-orm";
import * as jose from "jose";
import crypto from "node:crypto";
import { getRequestEvent } from "solid-js/web";
import zod from "zod";

const schemaValidator = <S extends zod.ZodType, R>(
  schema: S,
  fn: (args: zod.infer<S>) => R,
) => {
  return (args: unknown) => {
    const result = schema.safeParse(args);
    if (!result.success) {
      throw new Error("Invalid input");
    }
    return fn(result.data);
  };
};

const genOtp = () => {
  const bytes = crypto.randomBytes(6);
  const chars = [];
  const ZERO_CHAR_CODE = "0".charCodeAt(0);
  const NINE_CHAR_CODE = "9".charCodeAt(0);

  for (let i = 0; i < bytes.length; i++) {
    const char = String.fromCharCode(
      (bytes[i] % (NINE_CHAR_CODE - ZERO_CHAR_CODE + 1)) + ZERO_CHAR_CODE,
    );
    chars.push(char);
  }

  const otp = chars.join("");
  return otp;
};

const hashString = async (str: string) => {
  const salt = crypto.randomBytes(16).toString("hex");

  const derivedKey = await new Promise<Buffer>((res, rej) =>
    crypto.scrypt(str, salt, 64, (err, key) => {
      if (err) rej(err);
      else res(key);
    }),
  );

  const hash = derivedKey.toString("hex");

  return {
    salt,
    hash,
    combined: `${salt}:${hash}`,
  };
};

const verifyHash = async ({
  str,
  strHashed,
}: {
  str: string;
  strHashed: string;
}) => {
  const [salt, hash] = strHashed.split(":");

  const derivedKey = await new Promise<Buffer>((res, rej) =>
    crypto.scrypt(str, salt, 64, (err, key) => {
      if (err) rej(err);
      else res(key);
    }),
  );

  const hashToVerify = derivedKey.toString("hex");
  return hash === hashToVerify;
};

type TjwtPayload = {
  id: number;
  exp: number;
};

const verifyJwt = async ({
  token,
  secret,
}: {
  token: string;
  secret: string;
}) => {
  try {
    const { payload } = await jose.jwtVerify<TjwtPayload>(
      token,
      new TextEncoder().encode(secret),
    );
    if (payload.exp < Math.floor(Date.now() / 1000)) {
      console.error("JWT has expired");
      return null;
    }
    return payload;
  } catch (err) {
    console.error("JWT verification failed:", err);
    return null;
  }
};

const signJwt = async ({
  payload,
  secret,
}: {
  payload: TjwtPayload;
  secret: string;
}) => {
  const jwt = await new jose.SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .sign(new TextEncoder().encode(secret));
  return jwt;
};

const JWT_TOKEN_NAME = "token";
const PIN_SESSION_TOKEN_NAME = "pin_session";

const CAUSES = {
  NO_TOKEN: "No token provided",
  INVALID_TOKEN: "Invalid token",
  PIN_SESSION_REQUIRED: "Pin session required",
  INVALID_PIN_SESSION: "Invalid pin session",
};

const requirePinSession = async ({ userId }: { userId: number }) => {
  const token = getCookie(PIN_SESSION_TOKEN_NAME);
  if (!token) {
    throw new Error("Pin confirmation is required", {
      cause: CAUSES.PIN_SESSION_REQUIRED,
    });
  }

  const payload = await Helpers.jwt.verifyJwt({
    token,
    secret: getContext().config.JwtSecret,
  });

  if (!payload || payload.id !== userId) {
    throw new Error("Pin confirmation is required", {
      cause: CAUSES.INVALID_PIN_SESSION,
    });
  }
};

const getUser = async (
  { ignorePinSession }: { ignorePinSession?: boolean } = {
    ignorePinSession: false,
  },
) => {
  const token = getCookie(JWT_TOKEN_NAME);
  if (!token) {
    throw new Error("Unauthorized", { cause: CAUSES.NO_TOKEN });
  }
  const { db } = await getContext();

  const payload = await Helpers.jwt.verifyJwt({
    token,
    secret: getContext().config.JwtSecret,
  });
  if (!payload) {
    throw new Error("Unauthorized", { cause: CAUSES.INVALID_TOKEN });
  }

  const userId = payload.id;

  const userSchema = await db
    .select()
    .from(Schema.Users)
    .where(eq(Schema.Users.id, sql.placeholder("userId")))
    .prepare();
  const user = await userSchema.get({
    userId,
  });
  if (!user) {
    throw new Error("Unauthorized");
  }

  const userAuth = await db
    .select()
    .from(Schema.UserAuth)
    .where(eq(Schema.UserAuth.userId, sql.placeholder("userId")))
    .prepare()
    .get({ userId });
  if (!userAuth) {
    throw new Error("Unauthorized");
  }

  if (userAuth.pin && !ignorePinSession) {
    await Helpers.auth.requirePinSession({ userId: user.id }).catch((e) => {
      console.log("Error requiring PIN session:", e);
      throw redirect("/enter-pin");
    });
  }

  return user;
};

export const Helpers = {
  schemaValidator: schemaValidator,
  genOtp,
  hash: {
    hashString,
    verifyHash,
  },
  jwt: {
    verifyJwt,
    signJwt,
  },
  auth: {
    getUser,
    requirePinSession,
    CAUSES,
    JWT_TOKEN_NAME,
    PIN_SESSION_TOKEN_NAME,
  },
};
