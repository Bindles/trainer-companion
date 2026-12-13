import React from 'react';
import { useChat } from '../../chat/ChatProvider';
import { ChatList } from './list';
import { ChatRoomView } from './room';

export function ChatScreen() {
  const { activeRoom } = useChat();

  // Chat stays on the local BroadcastChannel relay until the optional project
  // relay has both an endpoint and its lazy client. Opening Chat therefore
  // never downloads Supabase; the provider loads it only when configured.
  return activeRoom ? <ChatRoomView /> : <ChatList />;
}
