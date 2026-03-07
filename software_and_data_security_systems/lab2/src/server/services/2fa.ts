import { getContext } from "@root/src/server/context";
import { Schema } from "@root/src/server/db";
import { Helpers } from "@root/src/server/helpers";
import { TwoFactor } from "@root/src/server/totp";
import { eq, sql } from "drizzle-orm/sql";

const enable2faStart = async () => {
  const user = await Helpers.auth.getUser();
  const { db } = getContext();
  const authUser = await db
    .select()
    .from(Schema.UserAuth)
    .where(eq(Schema.UserAuth.userId, sql.placeholder("userId")))
    .prepare()
    .get({ userId: user.id });
  if (!authUser) {
    throw new Error("Unauthorized");
  }
  if (authUser.twoFactorEnabled) {
    throw new Error("2FA is already enabled");
  }

  const secret = TwoFactor.generateSecret();
  const uri = TwoFactor.getTotpUri({
    secret,
    user: authUser.userId.toString(),
  });

  await db
    .update(Schema.UserAuth)
    .set({
      twoFactorEnabled: 0,
      twoFactorSecret: secret,
    })
    .where(eq(Schema.UserAuth.userId, user.id))
    .run();

  return {
    uri,
  };
};

const enable2faFinish = async ({ otp }: { otp: string }) => {
  const user = await Helpers.auth.getUser();
  const { db } = getContext();

  const isValid = await verify2fa({
    userId: user.id,
    otp,
    initial: true,
  });
  if (!isValid) {
    throw new Error("Invalid OTP");
  }

  await db
    .update(Schema.UserAuth)
    .set({ twoFactorEnabled: 1 })
    .where(eq(Schema.UserAuth.userId, user.id))
    .run();

  return {
    success: true,
  };
};

const verify2fa = async ({
  userId,
  otp,
  initial = false,
}: {
  userId: number;
  otp: string;
  initial: boolean;
}) => {
  const { db } = await getContext();
  const authUser = await db
    .select()
    .from(Schema.UserAuth)
    .where(eq(Schema.UserAuth.userId, sql.placeholder("userId")))
    .prepare()
    .get({ userId });
  if (!authUser) {
    return false;
  }
  if (!authUser.twoFactorEnabled && !initial) {
    return false;
  }
  if (!authUser.twoFactorSecret) {
    return false;
  }

  const isValid = TwoFactor.verifyTotp({
    secret: authUser.twoFactorSecret,
    token: otp,
  });

  return isValid;
};

export const twoFactor = {
  enable2faStart,
  enable2faFinish,
  verify2fa,
};
