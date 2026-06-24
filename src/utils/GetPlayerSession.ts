import axios from "axios";
import type { PlayerSession } from "../interfaces/SessionInterfaces";

const getPlayerSession = async (): Promise<PlayerSession> => {
  const response = await axios.get<PlayerSession>("/api/session/me", {
    withCredentials: true,
  });
  return response.data;
};

export { getPlayerSession };
