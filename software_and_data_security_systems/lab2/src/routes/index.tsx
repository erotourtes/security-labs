import { api } from "@root/src/server/api";
import { User } from "@root/src/server/api/types";
import {
  A,
  createAsync,
  useNavigate,
  type RouteDefinition,
} from "@solidjs/router";
import { createEffect, Match, Show, Switch } from "solid-js";

export const route = {
  async preload() {
    return await api.auth.getUser();
  },
} satisfies RouteDefinition;

export default function Home() {
  const user = createAsync(() => api.auth.getUser(), { deferStream: true });
  const navigate = useNavigate();

  createEffect(() => {
    const currentUser = user.latest;

    // Don't redirect while auth state is still loading.
    if (currentUser === undefined) {
      return;
    }

    if (!currentUser?.id) {
      navigate("/register", { replace: true });
    }

    if (currentUser?.requiresPasswordChange) {
      navigate("/set-password", { replace: true });
    }
  });

  return (
    <Switch>
      <Match when={!user.latest}>
        <p>Loading user...</p>
      </Match>
      <Match when={!user.latest?.id || user.latest.requiresPasswordChange}>
        <p>Redirecting...</p>
      </Match>
      <Match when={user.latest}>
        <AuthenticatedHome user={user.latest!} />
      </Match>
    </Switch>
  );
}

function AuthenticatedHome({ user }: { user: User }) {
  const navigate = useNavigate();

  return (
    <main class="w-full p-4 space-y-2">
      <h3 class="font-bold text-xl">Message board</h3>
      <Show when={user.twoFactorStep !== "enabled"}>
        <div class="p-4 bg-yellow-100 rounded">
          <p class="text-yellow-800">
            Your account is not protected with 2FA. Please enable it in your
            profile settings. Status is: {user.twoFactorStep}
          </p>
          <button
            class="mt-2 px-4 py-2 bg-yellow-200 text-yellow-800 rounded"
            onClick={() => navigate("/profile")}
          >
            Go to profile
          </button>
        </div>
      </Show>

      <div>
        <A href="/profile">Go to profile</A>
        <A href="/enter-pin" class="ml-4">
          Enter PIN
        </A>
        <A href="/set-password" class="ml-4">
          Set Password
        </A>
        <A href="/login" class="ml-4">
          Login
        </A>
        <A href="/register" class="ml-4">
          Register
        </A>
      </div>
    </main>
  );
}
