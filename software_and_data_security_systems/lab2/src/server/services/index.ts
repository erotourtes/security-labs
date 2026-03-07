"use server";

import { auth } from "./auth";
import { telegram } from "./telegram";
import { twoFactor } from "./2fa";

export const services = {
  auth,
  telegram,
  twoFactor,
};
