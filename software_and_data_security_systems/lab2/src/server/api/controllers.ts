import { Helpers } from "@root/src/server/helpers";
import { services } from "@root/src/server/services";
import zod from "zod";

const register = async (args: unknown[]) => {
  return Helpers.schemaValidator(
    zod.object({
      phoneNumber: zod.string().min(7).max(15),
    }),
    services.auth.register,
  )(args[0]);
};

const finishRegister = async (args: unknown[]) => {
  return Helpers.schemaValidator(
    zod.object({
      phoneNumber: zod.string().min(7).max(15),
      otp: zod.string().length(6),
    }),
    services.auth.finishRegister,
  )(args[0]);
};

const getUser = async () => {
  return services.auth.getUser();
};

const setPassword = async (args: unknown[]) => {
  return Helpers.schemaValidator(
    zod.object({
      password: zod.string().min(6),
    }),
    services.auth.setPassword,
  )(args[0]);
};

const login = async (args: unknown[]) => {
  return Helpers.schemaValidator(
    zod.object({
      phoneNumber: zod.string().min(7).max(15),
      password: zod.string().min(1),
      twoFactorCode: zod.string().min(6).max(8).optional(),
    }),
    services.auth.login,
  )(args[0]);
};

const getOtp = async (args: unknown[]) => {
  return Helpers.schemaValidator(
    zod.object({
      phoneNumber: zod.string().min(7).max(15),
    }),
    services.auth.getOtp,
  )(args[0]);
};

const renewPassword = async (args: unknown[]) => {
  return Helpers.schemaValidator(
    zod.object({
      phoneNumber: zod.string().min(7).max(15),
      otp: zod.string().length(6),
      newPassword: zod.string().min(6),
    }),
    services.auth.renewPassword,
  )(args[0]);
};

const setPin = async (args: unknown[]) => {
  return Helpers.schemaValidator(
    zod.object({
      pin: zod.string().regex(/^\d{4,8}$/),
    }),
    services.auth.setPin,
  )(args[0]);
};

const enterPin = async (args: unknown[]) => {
  return Helpers.schemaValidator(
    zod.object({
      pin: zod.string().regex(/^\d{4,8}$/),
    }),
    services.auth.enterPin,
  )(args[0]);
};

const enable2faStart = async () => {
  return await services.twoFactor.enable2faStart();
};

const enable2faFinish = async (args: unknown[]) => {
  return Helpers.schemaValidator(
    zod.object({
      otp: zod.string().min(6).max(8),
    }),
    services.twoFactor.enable2faFinish,
  )(args[0]);
};

export const controllers = {
  register,
  finishRegister,
  getUser,
  setPassword,
  login,
  getOtp,
  renewPassword,
  setPin,
  enterPin,
  enable2faStart,
  enable2faFinish,
};
