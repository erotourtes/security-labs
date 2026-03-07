import { api, revalidateQuery } from "@root/src/server/api";
import {
  action,
  useAction,
  useNavigate,
  useSubmissions,
} from "@solidjs/router";
import { createMemo, createSignal, Match, Show, Switch } from "solid-js";

export default function Register() {
  const [getCurStep, setCurStep] = createSignal<
    { type: "phone" } | { type: "otp"; phoneNumber: string }
  >({ type: "phone" });

  const register = useAction(api.auth.register);
  const finishRegister = useAction(api.auth.finishRegister);
  const navigate = useNavigate();

  const handleRegisterSubmitAction = action(async (data: FormData) => {
    const curStep = getCurStep();
    if (curStep.type === "phone") {
      const phoneNumber = data.get("phoneNumber") as string;
      await register({ phoneNumber });
      setCurStep({ type: "otp", phoneNumber });
      return;
    }

    if (curStep.type === "otp") {
      const otp = data.get("otp") as string;
      const phoneNumber = curStep.phoneNumber;
      await finishRegister({ phoneNumber, otp });
      revalidateQuery.auth.getUser();
      navigate("/");
    }
  }, "register-ui");
  const registerSubmissions = useSubmissions(handleRegisterSubmitAction);

  const lastRegisterSubmission = createMemo(() => {
    const lastSubmission = registerSubmissions.at(-1);
    if (!lastSubmission) {
      return null;
    }
    return lastSubmission;
  });

  return (
    <main class="">
      <h1 class="text-5xl">Register</h1>
      <Switch>
        <Match when={getCurStep().type === "phone"}>
          <form method="post" action={handleRegisterSubmitAction}>
            <div>
              <label for="phone-number-input">Phone Number</label>
              <input
                name="phoneNumber"
                placeholder="+1234567890"
                autocomplete="tel"
              />
            </div>
            <button type="submit">Register</button>
            <Show when={lastRegisterSubmission()}>
              {(last) => (
                <div>
                  <Show when={last().pending}>Submitting…</Show>

                  <Show when={last().error}>
                    <span>Failed: {String(last().error)}</span>
                  </Show>

                  <Show when={!last().pending && !last().error}>
                    <span>Done</span>
                  </Show>
                </div>
              )}
            </Show>
          </form>
        </Match>
        <Match when={getCurStep().type === "otp"}>
          {(_) => {
            const curStep = getCurStep();
            if (curStep.type !== "otp") {
              return null;
            }
            const phoneNumber = curStep.phoneNumber;

            return (
              <form method="post" action={handleRegisterSubmitAction}>
                <div>
                  <label for="phone-number-input">Phone Number</label>
                  <input name="phoneNumber" value={phoneNumber} readonly />
                </div>
                <div>
                  <label for="otp-input">OTP</label>
                  <input name="otp" placeholder="Enter OTP" />
                </div>
                <button type="submit">Confirm</button>
                <Show when={lastRegisterSubmission()}>
                  {(last) => (
                    <div>
                      <Show when={last().pending}>Submitting…</Show>

                      <Show when={last().error}>
                        <span>Failed: {String(last().error)}</span>
                      </Show>

                      <Show when={!last().pending && !last().error}>
                        <span>Done</span>
                      </Show>
                    </div>
                  )}
                </Show>
              </form>
            );
          }}
        </Match>
      </Switch>
      <div class="flex gap-2 mt-5">
        <button
          type="button"
          onClick={() => {
            navigate("/login");
          }}
        >
          Back to Login
        </button>
      </div>
    </main>
  );
}
