import { api, revalidateQuery } from "@root/src/server/api";
import { A, useAction, useNavigate } from "@solidjs/router";
import { createSignal, Show } from "solid-js";

export default function Login() {
  const navigate = useNavigate();
  const login = useAction(api.auth.login);
  const getOtp = useAction(api.auth.getOtp);
  const renewPassword = useAction(api.auth.renewPassword);

  const [mode, setMode] = createSignal<"login" | "renew">("login");
  const [phoneNumber, setPhoneNumber] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [twoFactorCode, setTwoFactorCode] = createSignal("");
  const [renewOtp, setRenewOtp] = createSignal("");
  const [renewNewPassword, setRenewNewPassword] = createSignal("");
  const [requiresTwoFactor, setRequiresTwoFactor] = createSignal(false);
  const [renewStep, setRenewStep] = createSignal<"request" | "confirm">(
    "request",
  );
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal("");
  const [success, setSuccess] = createSignal("");

  const resetMessages = () => {
    setError("");
    setSuccess("");
  };

  const handleLoginSubmit = async (e: Event) => {
    e.preventDefault();
    resetMessages();
    setPending(true);

    try {
      const result = await login({
        phoneNumber: phoneNumber(),
        password: password(),
        twoFactorCode: requiresTwoFactor() ? twoFactorCode() : undefined,
      });

      if (result?.requiresTwoFactor) {
        setRequiresTwoFactor(true);
        setSuccess("Enter your 2FA code to continue.");
        return;
      }

      revalidateQuery.auth.getUser();
      navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPending(false);
    }
  };

  const handleRenewRequest = async (e: Event) => {
    e.preventDefault();
    resetMessages();
    setPending(true);

    try {
      await getOtp({ phoneNumber: phoneNumber() });
      setRenewStep("confirm");
      setSuccess("OTP sent. Enter it to renew your password.");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPending(false);
    }
  };

  const handleRenewConfirm = async (e: Event) => {
    e.preventDefault();
    resetMessages();
    setPending(true);

    try {
      await renewPassword({
        phoneNumber: phoneNumber(),
        otp: renewOtp(),
        newPassword: renewNewPassword(),
      });
      setPassword(renewNewPassword());
      setMode("login");
      setRequiresTwoFactor(false);
      setRenewStep("request");
      setSuccess(
        "Password renewed successfully. You can now login with your new password.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPending(false);
    }
  };

  return (
    <main class="w-full p-4 space-y-2">
      <h1 class="text-3xl font-bold">Login</h1>

      <div class="flex gap-2 mb-5">
        <button
          type="button"
          onClick={() => {
            setMode("login");
            resetMessages();
          }}
        >
          Login
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("renew");
            setRequiresTwoFactor(false);
            setRenewStep("request");
            resetMessages();
          }}
        >
          Renew Password
        </button>
        <button
          type="button"
          onClick={() => {
            navigate("/register");
          }}
        >
          Register
        </button>
      </div>

      <Show when={mode() === "login"}>
        <form onSubmit={handleLoginSubmit} class="space-y-2">
          <div>
            <label for="login-phone-number-input">Phone Number</label>
            <input
              id="login-phone-number-input"
              name="phoneNumber"
              placeholder="+1234567890"
              autocomplete="tel"
              value={phoneNumber()}
              onInput={(e) =>
                setPhoneNumber((e.target as HTMLInputElement).value)
              }
            />
          </div>
          <div>
            <label for="login-password-input">Password</label>
            <input
              id="login-password-input"
              name="password"
              type="password"
              autocomplete="current-password"
              value={password()}
              onInput={(e) => setPassword((e.target as HTMLInputElement).value)}
            />
          </div>

          <Show when={requiresTwoFactor()}>
            <div>
              <label for="login-2fa-input">2FA code</label>
              <input
                id="login-2fa-input"
                name="twoFactorCode"
                placeholder="123456"
                autocomplete="one-time-code"
                value={twoFactorCode()}
                required={requiresTwoFactor()}
                onInput={(e) =>
                  setTwoFactorCode((e.target as HTMLInputElement).value)
                }
              />
            </div>
          </Show>

          <button type="submit" disabled={pending()}>
            {requiresTwoFactor() ? "Verify 2FA" : "Login"}
          </button>
        </form>
      </Show>

      <Show when={mode() === "renew" && renewStep() === "request"}>
        <form onSubmit={handleRenewRequest} class="space-y-2">
          <div>
            <label for="renew-phone-number-input">Phone Number</label>
            <input
              id="renew-phone-number-input"
              name="phoneNumber"
              placeholder="+1234567890"
              autocomplete="tel"
              value={phoneNumber()}
              onInput={(e) =>
                setPhoneNumber((e.target as HTMLInputElement).value)
              }
            />
          </div>
          <button type="submit" disabled={pending()}>
            Send OTP
          </button>
        </form>
      </Show>

      <Show when={mode() === "renew" && renewStep() === "confirm"}>
        <form onSubmit={handleRenewConfirm} class="space-y-2">
          <div>
            <label for="renew-otp-input">OTP</label>
            <input
              id="renew-otp-input"
              name="otp"
              placeholder="123456"
              autocomplete="one-time-code"
              value={renewOtp()}
              onInput={(e) => setRenewOtp((e.target as HTMLInputElement).value)}
            />
          </div>
          <div>
            <label for="renew-new-password-input">New Password</label>
            <input
              id="renew-new-password-input"
              name="newPassword"
              type="password"
              placeholder="Enter new password"
              autocomplete="new-password"
              value={renewNewPassword()}
              onInput={(e) =>
                setRenewNewPassword((e.target as HTMLInputElement).value)
              }
            />
          </div>
          <button type="submit" disabled={pending()}>
            Confirm renewal
          </button>
        </form>
      </Show>

      <Show when={error()}>
        <p style={{ color: "red" }} role="alert">
          {error()}
        </p>
      </Show>

      <Show when={success()}>
        <p>{success()}</p>
      </Show>
    </main>
  );
}
