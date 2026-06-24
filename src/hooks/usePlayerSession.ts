import { useEffect, useState } from "react";
import type { PlayerSession } from "../interfaces/SessionInterfaces";
import { getPlayerSession } from "../utils/GetPlayerSession";

const usePlayerSession = () => {
  const [playerSession, setPlayerSession] = useState<PlayerSession | null>(null);
  const [isLoadingPlayerSession, setIsLoadingPlayerSession] = useState(true);
  const [playerSessionError, setPlayerSessionError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const loadPlayerSession = async () => {
      try {
        const session = await getPlayerSession();
        if (cancelled) {
          return;
        }
        setPlayerSession(session);
        setPlayerSessionError(null);
      } catch (error) {
        if (cancelled) {
          return;
        }
        console.error("Failed to initialize player session:", error);
        setPlayerSessionError("Failed to initialize player session.");
      } finally {
        if (!cancelled) {
          setIsLoadingPlayerSession(false);
        }
      }
    };

    loadPlayerSession();

    return () => {
      cancelled = true;
    };
  }, []);

  return { playerSession, isLoadingPlayerSession, playerSessionError };
};

export { usePlayerSession };
