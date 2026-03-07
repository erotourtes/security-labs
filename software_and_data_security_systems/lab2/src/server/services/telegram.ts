import { getContext } from "@root/src/server/context";

const sendOtpToTelegram = async ({
  phoneNumber,
  expiredInSeconds,
  otp,
}: {
  phoneNumber: string;
  otp: string;
  expiredInSeconds: number;
}) => {
  if (otp.length < 4 || otp.length > 8) {
    throw new Error("OTP must be between 4 and 8 characters long");
  }
  const payload = {
    phone_number: phoneNumber,
    code: otp,
    access_token: getContext().config.TelegramApiToken,
    ttl: expiredInSeconds,
  };

  const url = new URL(
    "https://gatewayapi.telegram.org/sendVerificationMessage",
  );
  const result = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!result.ok) {
    const errorText = await result.text();
    throw new Error(`Failed to send OTP: ${errorText}`);
  }

  const body = await result.json();
  if (body.error) {
    throw new Error(`Telegram API error: ${body.error}`);
  }

  return true;
};

export const telegram = {
  sendOtpToTelegram,
};
