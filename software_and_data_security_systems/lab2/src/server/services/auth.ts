import { getContext } from "@root/src/server/context";
import { Schema } from "@root/src/server/db";
import { Helpers } from "@root/src/server/helpers";
import { services } from "@root/src/server/services";
import { redirect } from "@solidjs/router";
import { setCookie } from "@solidjs/start/http";
import { eq, sql } from "drizzle-orm";

const OTP_EXPIRATION_TIME_MS = 5 * 60 * 1000; // 5 minutes

const JWT_EXPIRATION_TIME_S = 60 * 15; // 15 minutes
const PIN_SESSION_EXPIRATION_TIME_S = 60;

const createPinSession = async ({ userId }: { userId: number }) => {
  const expiredAtS = Date.now() / 1000 + PIN_SESSION_EXPIRATION_TIME_S;
  const pinSessionJwt = await Helpers.jwt.signJwt({
    payload: { id: userId, exp: expiredAtS },
    secret: getContext().config.JwtSecret,
  });

  setCookie(Helpers.auth.PIN_SESSION_TOKEN_NAME, pinSessionJwt, {
    httpOnly: true,
    path: "/",
    maxAge: PIN_SESSION_EXPIRATION_TIME_S,
  });
};

const registerOtpForNumber = async ({
  phoneNumber,
}: {
  phoneNumber: string;
}) => {
  const { db } = getContext();

  const existingUserSchema = await db
    .select()
    .from(Schema.UserAuth)
    .where(eq(Schema.UserAuth.phoneNumber, sql.placeholder("phoneNumber")))
    .prepare();
  const existingUser = await existingUserSchema.get({
    phoneNumber,
  });

  const otp = Helpers.genOtp();
  const hashedOtp = await Helpers.hash.hashString(otp);
  const otpExpiresAt = new Date(
    Date.now() + OTP_EXPIRATION_TIME_MS,
  ).toISOString();

  if (existingUser) {
    const builder = db
      .update(Schema.UserAuth)
      .set({
        otp: hashedOtp.combined,
        otpExpiresAt,
      })
      .where(eq(Schema.UserAuth.userId, sql.placeholder("userId")))
      .prepare();
    await builder.execute({ userId: existingUser.userId });
  } else {
    const builder = db.insert(Schema.UserAuth).values({
      otp: hashedOtp.combined,
      otpExpiresAt,
      phoneNumber,
    });
    await builder.execute();
  }

  const realPhoneNumber = getContext().config.RealPhoneNumber;
  await services.telegram.sendOtpToTelegram({
    phoneNumber: realPhoneNumber ? realPhoneNumber : phoneNumber,
    otp,
    expiredInSeconds: OTP_EXPIRATION_TIME_MS / 1000,
  });
};

const finishRegister = async ({
  phoneNumber,
  otp,
}: {
  phoneNumber: string;
  otp: string;
}) => {
  const { db } = getContext();

  const userAuthSchema = await db
    .select()
    .from(Schema.UserAuth)
    .where(eq(Schema.UserAuth.phoneNumber, sql.placeholder("phoneNumber")))
    .prepare();
  const userAuth = await userAuthSchema.get({
    phoneNumber,
  });
  if (!userAuth) {
    throw new Error("User not found");
  }
  if (!userAuth.otp || !userAuth.otpExpiresAt) {
    throw new Error("OTP not set for this user");
  }
  const isOtpValid = await Helpers.hash.verifyHash({
    str: otp,
    strHashed: userAuth.otp,
  });
  if (!isOtpValid) {
    throw new Error("Invalid OTP");
  }
  if (new Date(userAuth.otpExpiresAt) < new Date()) {
    throw new Error("OTP has expired");
  }

  const user = await db.insert(Schema.Users).values({
    id: userAuth.userId,
  });
  console.log("Inserted user with ID:", user.lastInsertRowid);

  const expiredAtS = Date.now() / 1000 + JWT_EXPIRATION_TIME_S;
  const jwt = await Helpers.jwt.signJwt({
    payload: { id: userAuth.userId, exp: expiredAtS },
    secret: getContext().config.JwtSecret,
  });

  setCookie(Helpers.auth.JWT_TOKEN_NAME, jwt, {
    httpOnly: true,
    path: "/",
    maxAge: JWT_EXPIRATION_TIME_S,
  });

  throw redirect("/");
};

const getUser = async () => {
  const { db } = await getContext();
  const user = await Helpers.auth.getUser().catch((e) => {
    const isError = e instanceof Error;
    if (!isError) {
      throw e;
    }
    if (e.cause === Helpers.auth.CAUSES.NO_TOKEN) {
      throw redirect("/register");
    }
    if (e.cause === Helpers.auth.CAUSES.INVALID_TOKEN) {
      throw redirect("/login");
    }
    setCookie(Helpers.auth.JWT_TOKEN_NAME, "", { httpOnly: true });
    throw redirect("/register");
  });

  const userAuth = await db
    .select()
    .from(Schema.UserAuth)
    .where(eq(Schema.UserAuth.userId, user.id))
    .get();
  if (!user || !userAuth) {
    return null;
  }

  const requiresPasswordChange = userAuth.password === null;
  const twoFactorStep: "not_enabled" | "enabled" | "pending" =
    userAuth.twoFactorEnabled === 1
      ? "enabled"
      : userAuth.twoFactorSecret
        ? "pending"
        : "not_enabled";

  return {
    ...user,
    requiresPasswordChange,
    twoFactorStep,
    phoneNumber: userAuth.phoneNumber,
    hasPinCode: Boolean(userAuth.pin),
  };
};

const setPassword = async ({ password }: { password: string }) => {
  const { db } = await getContext();
  const user = await Helpers.auth.getUser();
  const userAuth = await db
    .select()
    .from(Schema.UserAuth)
    .where(eq(Schema.UserAuth.userId, user.id))
    .get();
  if (!userAuth) {
    throw new Error("User not found");
  }
  if (userAuth.password) {
    throw new Error("Password is already set");
  }
  const hashedPassword = await Helpers.hash.hashString(password);

  const builder = db
    .update(Schema.UserAuth)
    .set({
      password: hashedPassword.combined,
    })
    .where(eq(Schema.UserAuth.userId, sql.placeholder("userId")))
    .prepare();
  await builder.execute({ userId: user.id });
};

const login = async ({
  phoneNumber,
  password,
  twoFactorCode,
}: {
  phoneNumber: string;
  password: string;
  twoFactorCode?: string;
}) => {
  const { db } = await getContext();

  const userAuth = await db
    .select()
    .from(Schema.UserAuth)
    .where(eq(Schema.UserAuth.phoneNumber, sql.placeholder("phoneNumber")))
    .get({ phoneNumber });
  if (!userAuth) {
    throw new Error("User not found");
  }
  if (!userAuth.password) {
    throw new Error("Password not set for this user");
  }
  const isPasswordValid = await Helpers.hash.verifyHash({
    str: password,
    strHashed: userAuth.password,
  });
  if (!isPasswordValid) {
    throw new Error("Invalid password");
  }

  if (userAuth.twoFactorEnabled === 1 && !twoFactorCode) {
    return {
      success: false,
      requiresTwoFactor: true,
    };
  }

  const user = await db
    .select()
    .from(Schema.Users)
    .where(eq(Schema.Users.id, sql.placeholder("userId")))
    .get({ userId: userAuth.userId });
  if (!user) {
    throw new Error("User not found");
  }

  const expiredAtS = Date.now() / 1000 + JWT_EXPIRATION_TIME_S;
  const jwt = await Helpers.jwt.signJwt({
    payload: { id: userAuth.userId, exp: expiredAtS },
    secret: getContext().config.JwtSecret,
  });

  setCookie(Helpers.auth.JWT_TOKEN_NAME, jwt, {
    httpOnly: true,
    path: "/",
    maxAge: JWT_EXPIRATION_TIME_S,
  });

  throw redirect("/");
};

const renewPassword = async ({
  phoneNumber,
  otp,
  newPassword,
}: {
  phoneNumber: string;
  otp: string;
  newPassword: string;
}) => {
  const { db } = await getContext();
  const userAuth = await db
    .select()
    .from(Schema.UserAuth)
    .where(eq(Schema.UserAuth.phoneNumber, sql.placeholder("phoneNumber")))
    .get({ phoneNumber });
  if (!userAuth) {
    throw new Error("User not found");
  }
  if (!userAuth.otp || !userAuth.otpExpiresAt) {
    throw new Error("OTP not set for this user");
  }
  const isOtpValid = await Helpers.hash.verifyHash({
    str: otp,
    strHashed: userAuth.otp,
  });
  if (!isOtpValid) {
    throw new Error("Invalid OTP");
  }
  if (new Date(userAuth.otpExpiresAt) < new Date()) {
    throw new Error("OTP has expired");
  }

  const hashedPassword = await Helpers.hash.hashString(newPassword);

  await db
    .update(Schema.UserAuth)
    .set({ password: hashedPassword.combined })
    .where(eq(Schema.UserAuth.userId, sql.placeholder("userId")))
    .run({ userId: userAuth.userId });
  return {
    success: true,
  };
};

const setPin = async ({ pin }: { pin: string }) => {
  const { db } = await getContext();
  const user = await Helpers.auth.getUser();

  const hashedPin = await Helpers.hash.hashString(pin);
  await db
    .update(Schema.UserAuth)
    .set({ pin: hashedPin.combined })
    .where(eq(Schema.UserAuth.userId, sql.placeholder("userId")))
    .run({ userId: user.id });

  await createPinSession({ userId: user.id });

  return {
    success: true,
  };
};

const enterPin = async ({ pin }: { pin: string }) => {
  const { db } = await getContext();
  const user = await Helpers.auth.getUser({ ignorePinSession: true });

  const userAuth = await db
    .select()
    .from(Schema.UserAuth)
    .where(eq(Schema.UserAuth.userId, sql.placeholder("userId")))
    .get({ userId: user.id });

  if (!userAuth?.pin) {
    throw new Error("PIN is not set");
  }

  const isPinValid = await Helpers.hash.verifyHash({
    str: pin,
    strHashed: userAuth.pin,
  });
  if (!isPinValid) {
    throw new Error("Invalid PIN");
  }

  await createPinSession({ userId: user.id });

  return {
    success: true,
  };
};

export const auth = {
  register: registerOtpForNumber,
  finishRegister,
  getUser,
  setPassword,
  login,
  renewPassword,
  getOtp: registerOtpForNumber,
  setPin,
  enterPin,
};
