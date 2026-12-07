import React from 'react';
import { useChat } from '../../chat/ChatProvider';
import { ChatList } from './list';
import { ChatRoomView } from './room';

export function ChatScreen() {
  const { activeRoom } = useChat();

  // Signed-out Chat stays on the local BroadcastChannel relay. The cloud relay
  // is only used when AuthProvider has already loaded its client for a stored
  // session or an account action, so opening Chat never downloads Supabase.
  return activeRoom ? <ChatRoomView /> : <ChatList />;
}
