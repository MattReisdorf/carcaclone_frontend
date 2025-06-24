import React, { useEffect, useRef, useState } from "react";
import { ChatMessage } from "../interfaces/LobbyInterfaces";
import { Client } from "@stomp/stompjs";
import { Game } from "../interfaces/GameInterfaces";
import SendSquare from "./SendSquare";
import XMark from "./XMark";

interface ChatProps {
  isOpen: boolean;
  onClose: () => void;
  clientRef: React.RefObject<Client | null>;
  chatMessages: ChatMessage[];
  gameId: string | undefined;
  gameState: Game | null;
  senderId: string | null;
  senderName: string | null;
}

const ChatDrawer: React.FC<ChatProps> = ({
  isOpen,
  onClose,
  clientRef,
  chatMessages,
  gameId,
  gameState,
  senderId,
  senderName,
}) => {
  // Chat Draft State
  const [chatDraft, setChatDraft] = useState<string>("");

  // Send Chat Handler
  const handleSendChat = () => {
    if (!chatDraft.trim() || !clientRef.current) {
      console.log("Not Chat Draft or Not Currnet ClientRef");
      return;
    }
    const message: ChatMessage = {
      lobbyId: gameId!,
      senderId: senderId!,
      senderName: senderName!,
      senderColor: gameState?.players.find(
        (player) => player.playerId === senderId,
      )?.playerColor!,
      content: chatDraft.trim(),
      timestamp: Date.now(),
    };
    clientRef.current.publish({
      destination: `/app/chat/${gameId}`,
      body: JSON.stringify(message),
    });
    setChatDraft("");
  };

  // --- AUTOMATICALLY SCROLLS TO THE BOTTOM OF THE CHAT WINDOW WHENEVER THERE'S A NEW MESSAGE ---
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "instant" });
  }, [chatMessages]);
  // --- ---

  return (
    <>
      <div
        className={`bg-mirage-900/80 fixed inset-0 z-40 transition-opacity duration-200 ${isOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"} `}
        onClick={onClose}
      />

      <div
        className={`xs:w-100 fixed inset-y-0 overflow-x-auto right-0 z-50 flex h-full w-full max-w-full transform flex-col items-center justify-center gap-2 bg-white p-4 shadow-xl transition-transform duration-200 ${isOpen ? "translate-x-0" : "translate-x-full"} `}
      >
        <div className="flex h-8 w-full items-center justify-end">
          <div className="h-8 w-8 hover:cursor-pointer">
            <button className="h-full w-full cursor-pointer" onClick = {onClose} >
              <XMark outline="black" />
            </button>
          </div>
        </div>

        <div className="flex w-full flex-1 overflow-y-auto">
          <div className="flex w-full flex-col overflow-y-hidden">
            <div className="hide-scrollbar mb-2 flex-1 space-y-2 overflow-y-auto">
              {chatMessages.map((message, index) => {
                const player = gameState?.players.find(
                  (player) => player.playerId === message.senderId,
                );
                const color = player?.playerColor ?? message.senderColor;
                return (
                  <div key={index} className="font-roboto rounded-lg p-2">
                    <strong className={`text-${color}-500`}>
                      {message.senderName}
                    </strong>
                    : {message.content}
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>
            <div className="flex w-full gap-2">
              <input
                className="placeholder-alabaster-700 border-alabaster-700 text-alabaster-700 active:text-alabaster-900 focus:text-alabaster-900 active:border-alabaster-900 focus:border-alabaster-900 flex-1 rounded border p-2 focus:ring-0 focus:outline-none"
                value={chatDraft}
                onChange={(event) => setChatDraft(event.target.value)}
                onKeyDown={(event) => event.key === "Enter" && handleSendChat()}
                placeholder="Type a message..."
              />
              <button className="bg-picton-blue-950/30 hover:bg-picton-blue-950/50 cursor-pointer rounded p-2 hover:scale-104">
                <SendSquare
                  height={30}
                  width={30}
                  fill={"#f8fafc"}
                  outline={"#000"}
                />
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default ChatDrawer;
