import { api, revalidateQuery } from "@root/src/server/api";
import { User } from "@root/src/server/api/types";
import {
  A,
  action,
  createAsync,
  useAction,
  type RouteDefinition,
} from "@solidjs/router";
import QRCode from "qrcode";
import {
  createEffect,
  createSignal,
  Match,
  Show,
  Suspense,
  Switch,
} from "solid-js";

export const route = {
  async preload() {
    return await api.auth.getUser();
  },
} satisfies RouteDefinition;

function ProfileInner({ user }: { user: User }) {
  const enable2faStart = useAction(api.twoFactor.enable2faStart);
  const enable2faFinish = useAction(api.twoFactor.enable2faFinish);
  const setPin = useAction(api.auth.setPin);
  const [error, setError] = createSignal<string | null>(null);
  const [twoFactorUri, setTwoFactorUri] = createSignal();
  const [pin, setPinValue] = createSignal("");
  const [pinMessage, setPinMessage] = createSignal<string | null>(null);
  let canvasRef: HTMLCanvasElement | undefined = undefined;

  createEffect(() => {
    const uri = twoFactorUri();
    if (!uri) {
      return;
    }
    if (!canvasRef) {
      console.error("Canvas ref is not set");
      return;
    }
    QRCode.toCanvas(canvasRef, uri, (err) => {
      if (err) {
        console.error(err);
      }
    });
  });

  const handleEnable2faStart = async () => {
    const result = await enable2faStart();
    setTwoFactorUri(result.uri);
  };

  const handleEnable2faFinish = action(async (data: FormData) => {
    console.log(
      "Finishing 2FA setup with data:",
      Object.fromEntries(data.entries()),
    );
    const otp = data.get("code") as string;
    const result = await enable2faFinish({ otp }).catch((err) => {
      console.error("Error enabling 2FA:", err);
      setError(err instanceof Error ? err.message : String(err));
    });
    console.log("2FA setup finished with result:", result);
    revalidateQuery.auth.getUser();
  }, "enable-2fa-finish-ui");

  const handleSetPin = async (e: Event) => {
    e.preventDefault();
    setError(null);
    setPinMessage(null);

    try {
      await setPin({ pin: pin() });
      setPinValue("");
      setPinMessage("PIN code saved and PIN session opened for 1 minute.");
      revalidateQuery.auth.getUser();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div>
      <A href="/">Home</A>
      <h1>Profile</h1>
      <p>Phone number: {user.phoneNumber}</p>
      <div class="p-4 bg-slate-100 rounded space-y-2">
        <h2 class="font-semibold">PIN protection</h2>
        <Show when={user.hasPinCode}>
          <p>PIN code is already set for this account.</p>
        </Show>

        <Show when={!user.hasPinCode}>
          <form onSubmit={handleSetPin} class="space-y-2">
            <label for="set-pin-input">Set PIN (4-8 digits)</label>
            <input
              id="set-pin-input"
              type="password"
              inputmode="numeric"
              autocomplete="off"
              value={pin()}
              onInput={(e) => setPinValue((e.target as HTMLInputElement).value)}
            />
            <button type="submit">Save PIN</button>
          </form>
        </Show>

        <Show when={pinMessage()}>
          <p class="text-green-700">{pinMessage()}</p>
        </Show>
      </div>
      <Switch>
        <Match when={user.twoFactorStep !== "enabled" && !twoFactorUri()}>
          <div class="p-4 bg-yellow-100 rounded">
            <p class="text-yellow-800">
              Your account is not protected with 2FA. Please enable it to secure
              your account.
            </p>
            <button
              class="mt-2 px-4 py-2 bg-yellow-200 text-yellow-800 rounded"
              onClick={() => handleEnable2faStart()}
            >
              Enable 2FA
            </button>
          </div>
        </Match>
        <Match when={user.twoFactorStep !== "enabled" && twoFactorUri()}>
          <div class="p-4 bg-blue-100 rounded">
            <p class="text-blue-800">Scan this QR code with your 2FA app:</p>
            <canvas ref={canvasRef} />
            <form method="post" action={handleEnable2faFinish}>
              <label for="code">Code</label>
              <input type="text" id="code" name="code" required />
              <button type="submit">Verify</button>
            </form>
            <Show when={error()}>
              <p class="text-red-800">Error: {error()}</p>
            </Show>
          </div>
        </Match>
        <Match when={user.twoFactorStep === "pending"}>
          <div class="p-4 bg-blue-100 rounded">
            <p class="text-blue-800">
              You have a pending 2FA setup. Please complete the setup to secure
              your account.
            </p>
          </div>
        </Match>
        <Match when={user.twoFactorStep === "enabled"}>
          <div class="p-4 bg-green-100 rounded">
            <p class="text-green-800">
              Your account is protected with 2FA. Great job!
            </p>
          </div>
        </Match>
      </Switch>
    </div>
  );
}

export default function Profile() {
  const user = createAsync(() => api.auth.getUser(), { deferStream: true });
  return (
    <Suspense fallback={<p>Loading profile...</p>}>
      <Show when={user.latest}>
        <ProfileInner user={user.latest!} />
      </Show>
    </Suspense>
  );
}
