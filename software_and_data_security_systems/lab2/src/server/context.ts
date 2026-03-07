import { getConfig } from "@root/src/server/config";
import { createConnection } from "@root/src/server/db";

const createContext = async () => {
  const config = getConfig();
  const db = await createConnection(config);

  return () => {
    return {
      db,
      config,
    };
  };
};

export const getContext = await createContext();
