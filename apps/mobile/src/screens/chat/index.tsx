import React, { useEffect, useRef } from 'react';
import type { Route } from '../../navigation';
import { useNav } from '../../navigation';
import { useChat } from '../../chat/ChatProvider';
import { ChatList } from './list';
import { ChatRoomView } from './room';

export function ChatScreen({ route }: { route?: Route }) {
  const { activeRoom, closeRoom, openRoomByCode } = useChat();
  const { replace } = useNav();
  const roomCode = route?.name === 'chat' ? route.roomCode : undefined;
  const requestedRoom = useRef<string | null>(null);
  const hadRoom = useRef(false);

  // `/chat/ABC123` is a reloadable room link. Opening it once by code recreates
  // the local room when needed; a later room switch does not fight the URL.
  useEffect(() => {
    if (!roomCode || requestedRoom.current === roomCode) return;
    requestedRoom.current = roomCode;
    void openRoomByCode(roomCode);
  }, [openRoomByCode, roomCode]);

  // A room link owns the room view. Closing the room (or browser Back to
  // `/chat`) must leave that view and write the list address, otherwise the
  // URL and the screen disagree until the next reload.
  useEffect(() => {
    if (roomCode && activeRoom) {
      hadRoom.current = true;
      return;
    }
    if (!roomCode && activeRoom) {
      closeRoom();
      hadRoom.current = false;
      return;
    }
    if (roomCode && hadRoom.current) {
      replace({ name: 'chat', key: `chat:list:${Date.now()}` });
    }
    hadRoom.current = false;
  }, [activeRoom, closeRoom, replace, roomCode]);

  // Chat stays on the local BroadcastChannel relay until the optional project
  // relay has both an endpoint and its lazy client. Opening Chat therefore
  // never downloads Supabase; the provider loads it only when configured.
  return activeRoom ? <ChatRoomView /> : <ChatList />;
}
