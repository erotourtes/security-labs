import type { services } from "@root/src/server/services";

export type User = NonNullable<
  Awaited<ReturnType<typeof services.auth.getUser>>
>;
