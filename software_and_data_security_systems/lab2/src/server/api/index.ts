import type { services } from "@root/src/server/services";
import { action, query, revalidate } from "@solidjs/router";

const register = action(
  async (...args: Parameters<typeof services.auth.register>) => {
    "use server";
    const { controllers } = await import("./controllers");
    return await controllers.register(args);
  },
  "register",
);

const finishRegister = action(
  async (...args: Parameters<typeof services.auth.finishRegister>) => {
    "use server";
    const { controllers } = await import("./controllers");
    return await controllers.finishRegister(args);
  },
  "finish-register",
);

const getUser = query(async () => {
  "use server";
  const { controllers } = await import("./controllers");
  return await controllers.getUser();
}, "get-user");

const setPassword = action(
  async (...args: Parameters<typeof services.auth.setPassword>) => {
    "use server";
    const { controllers } = await import("./controllers");
    return await controllers.setPassword(args);
  },
  "set-password",
);

const login = action(
  async (...args: Parameters<typeof services.auth.login>) => {
    "use server";
    const { controllers } = await import("./controllers");
    return await controllers.login(args);
  },
  "login",
);

const getOtp = action(
  async (...args: Parameters<typeof services.auth.getOtp>) => {
    "use server";
    const { controllers } = await import("./controllers");
    return await controllers.getOtp(args);
  },
  "get-otp",
);

const renewPassword = action(
  async (...args: Parameters<typeof services.auth.renewPassword>) => {
    "use server";
    const { controllers } = await import("./controllers");
    return await controllers.renewPassword(args);
  },
  "renew-password",
);

const setPin = action(
  async (...args: Parameters<typeof services.auth.setPin>) => {
    "use server";
    const { controllers } = await import("./controllers");
    return await controllers.setPin(args);
  },
  "set-pin",
);

const enterPin = action(
  async (...args: Parameters<typeof services.auth.enterPin>) => {
    "use server";
    const { controllers } = await import("./controllers");
    return await controllers.enterPin(args);
  },
  "enter-pin",
);

const enable2faStart = action(async () => {
  "use server";
  const { controllers } = await import("./controllers");
  return await controllers.enable2faStart();
}, "enable-2fa-start");

const enable2faFinish = action(
  async (...args: Parameters<typeof services.twoFactor.enable2faFinish>) => {
    "use server";
    const { controllers } = await import("./controllers");
    return await controllers.enable2faFinish(args);
  },
  "enable-2fa-finish",
);

export const api = {
  auth: {
    register,
    finishRegister,
    getUser,
    setPassword,
    login,
    getOtp,
    renewPassword,
    setPin,
    enterPin,
  },
  twoFactor: {
    enable2faStart,
    enable2faFinish,
  },
};

export const revalidateQuery = {
  auth: {
    getUser: () => {
      revalidate("get-user");
    },
  },
};
