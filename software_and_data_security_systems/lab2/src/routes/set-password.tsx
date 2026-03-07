import { api, revalidateQuery } from "@root/src/server/api";
import { useAction, useNavigate } from "@solidjs/router";
import { createSignal, Show } from "solid-js";

export default function SetPassword() {
  const [password, setPassword] = createSignal("");
  const [error, setError] = createSignal("");
  const navigate = useNavigate();
  const setPasswordAction = useAction(api.auth.setPassword);

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    setError("");
    try {
      await setPasswordAction({ password: password() });
      revalidateQuery.auth.getUser();
      navigate("/");
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      }
    }
  };

  return (
    <main class="w-full p-4 space-y-2">
      <h3 class="font-bold text-xl">Set a new password</h3>
      <form onSubmit={handleSubmit}>
        <div>
          <label for="password-input">New Password</label>
          <input
            id="password-input"
            name="password"
            type="password"
            autocomplete="new-password"
            value={password()}
            onInput={(e) => setPassword((e.target as HTMLInputElement).value)}
          />
        </div>
        <button type="submit">Set Password</button>
      </form>
      <Show when={error()}>
        <p style={{ color: "red" }} role="alert">
          {error()}
        </p>
      </Show>
    </main>
  );
}
