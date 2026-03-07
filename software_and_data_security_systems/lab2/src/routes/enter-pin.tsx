import { api, revalidateQuery } from "@root/src/server/api";
import { useAction, useNavigate } from "@solidjs/router";
import { createSignal, Show } from "solid-js";

export default function EnterPin() {
  const [pin, setPin] = createSignal("");
  const [error, setError] = createSignal("");
  const [pending, setPending] = createSignal(false);

  const navigate = useNavigate();
  const enterPin = useAction(api.auth.enterPin);

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    setError("");
    setPending(true);

    try {
      await enterPin({ pin: pin() });
      revalidateQuery.auth.getUser();
      navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPending(false);
    }
  };

  return (
    <main class="w-full p-4 space-y-2">
      <h1 class="text-2xl font-bold">Enter PIN</h1>
      <p>Your PIN session expired. Enter PIN to continue.</p>

      <form onSubmit={handleSubmit} class="space-y-2">
        <div>
          <label for="pin-input">PIN</label>
          <input
            id="pin-input"
            name="pin"
            type="password"
            inputmode="numeric"
            autocomplete="one-time-code"
            value={pin()}
            onInput={(e) => setPin((e.target as HTMLInputElement).value)}
          />
        </div>

        <button type="submit" disabled={pending()}>
          Continue
        </button>
      </form>

      <Show when={error()}>
        <p style={{ color: "red" }} role="alert">
          {error()}
        </p>
      </Show>
    </main>
  );
}
