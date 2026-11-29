import React, { useState, useEffect, useRef } from "react";
import { API_URL } from "../../lib/api";

interface Conversation {
  id: number;
  user_1_id: number;
  user_1_name: string;
  user_2_id: number;
  user_2_name: string;
  last_message_at: string;
  unread_count: number;
  last_message: string;
}

interface Message {
  id: number;
  sender_id: number;
  sender_name: string;
  content: string;
  created_at: string;
  is_read: boolean;
}

interface DirectMessagesProps {
  currentUserId: number;
}

export function DirectMessages({ currentUserId }: DirectMessagesProps) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConv, setSelectedConv] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const conversationsRequestInFlight = useRef(false);
  const messageRequestsInFlight = useRef(new Set<number>());
  const selectedConversationId = useRef<number | null>(null);
  selectedConversationId.current = selectedConv?.id ?? null;

  const sessionFetch = (input: RequestInfo | URL, init?: RequestInit) =>
    fetch(input, { ...init, credentials: "include" });

  useEffect(() => {
    fetchConversations();
    const poll = () => {
      if (document.visibilityState === "visible") void fetchConversations();
    };
    const interval = window.setInterval(poll, 15000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", poll);
    };
  }, []);

  useEffect(() => {
    if (selectedConv) {
      fetchMessages(selectedConv.id);
      markAsRead(selectedConv.id);
      const poll = () => {
        if (document.visibilityState === "visible") void fetchMessages(selectedConv.id);
      };
      const interval = window.setInterval(poll, 10000);
      document.addEventListener("visibilitychange", poll);
      return () => {
        window.clearInterval(interval);
        document.removeEventListener("visibilitychange", poll);
      };
    }
  }, [selectedConv]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  function scrollToBottom() {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }

  async function fetchConversations() {
    if (conversationsRequestInFlight.current) return;
    conversationsRequestInFlight.current = true;
    try {
      const res = await sessionFetch(`${API_URL}/api/social/conversations`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
      });
      if (!res.ok) throw new Error("Could not load conversations.");
      const data = await res.json();
      setConversations(data.conversations || []);
      setLoading(false);
    } catch (error) {
      console.error("Error fetching conversations:", error);
    } finally {
      conversationsRequestInFlight.current = false;
      setLoading(false);
    }
  }

  async function fetchMessages(conversationId: number) {
    if (messageRequestsInFlight.current.has(conversationId)) return;
    messageRequestsInFlight.current.add(conversationId);
    try {
      const res = await sessionFetch(
        `${API_URL}/api/social/conversations/${conversationId}/messages`,
        { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } }
      );
      if (!res.ok) throw new Error("Could not load messages.");
      const data = await res.json();
      if (selectedConversationId.current === conversationId) setMessages(data.messages || []);
    } catch (error) {
      console.error("Error fetching messages:", error);
    } finally {
      messageRequestsInFlight.current.delete(conversationId);
    }
  }

  async function markAsRead(conversationId: number) {
    try {
      await sessionFetch(
        `${API_URL}/api/social/conversations/${conversationId}/read`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
        }
      );
    } catch (error) {
      console.error("Error marking as read:", error);
    }
  }

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedConv || !newMessage.trim()) return;

    try {
      await sessionFetch(
        `${API_URL}/api/social/conversations/${selectedConv.id}/messages`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("token")}`,
          },
          body: JSON.stringify({ content: newMessage }),
        }
      );
      setNewMessage("");
      fetchMessages(selectedConv.id);
    } catch (error) {
      console.error("Error sending message:", error);
    }
  }

  async function archiveConversation(conversationId: number) {
    try {
      await sessionFetch(
        `${API_URL}/api/social/conversations/${conversationId}/archive`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
        }
      );
      fetchConversations();
      if (selectedConv?.id === conversationId) {
        setSelectedConv(null);
      }
    } catch (error) {
      console.error("Error archiving conversation:", error);
    }
  }

  if (loading) {
    return <div className="p-6 text-center">Loading conversations...</div>;
  }

  const otherUser = selectedConv
    ? selectedConv.user_1_id === currentUserId
      ? { id: selectedConv.user_2_id, name: selectedConv.user_2_name }
      : { id: selectedConv.user_1_id, name: selectedConv.user_1_name }
    : null;

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Conversations List */}
      <div className="w-80 border-r border-gray-200 bg-white overflow-y-auto">
        <div className="p-4 border-b border-gray-200">
          <h2 className="text-lg font-bold">Messages</h2>
        </div>
        {conversations.length === 0 ? (
          <div className="p-4 text-center text-gray-500">No conversations</div>
        ) : (
          <div>
            {conversations.map((conv) => {
              const isOtherUser =
                conv.user_1_id === currentUserId ? conv.user_2_id : conv.user_1_id;
              const otherName =
                conv.user_1_id === currentUserId ? conv.user_2_name : conv.user_1_name;

              return (
                <button
                  key={conv.id}
                  onClick={() => setSelectedConv(conv)}
                  className={`w-full px-4 py-3 text-left border-b border-gray-100 hover:bg-gray-50 transition ${
                    selectedConv?.id === conv.id ? "bg-blue-50 border-l-4 border-blue-500" : ""
                  }`}
                >
                  <div className="flex justify-between items-start">
                    <div className="flex-1">
                      <h3 className="font-semibold text-sm text-gray-900">{otherName}</h3>
                      <p className="text-xs text-gray-500 truncate">{conv.last_message}</p>
                    </div>
                    {conv.unread_count > 0 && (
                      <span className="ml-2 bg-blue-500 text-white rounded-full px-2 py-1 text-xs">
                        {conv.unread_count}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Messages Area */}
      {selectedConv && otherUser ? (
        <div className="flex-1 flex flex-col">
          {/* Header */}
          <div className="bg-white border-b border-gray-200 px-6 py-4 flex justify-between items-center">
            <h2 className="font-bold text-lg">{otherUser.name}</h2>
            <button
              onClick={() => archiveConversation(selectedConv.id)}
              className="text-gray-500 hover:text-gray-700 text-sm"
            >
              Archive
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.sender_id === currentUserId ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-xs px-4 py-2 rounded-lg ${
                    msg.sender_id === currentUserId
                      ? "bg-blue-500 text-white rounded-br-none"
                      : "bg-gray-200 text-gray-900 rounded-bl-none"
                  }`}
                >
                  <p className="text-sm">{msg.content}</p>
                  <p className={`text-xs mt-1 ${msg.sender_id === currentUserId ? "text-blue-100" : "text-gray-500"}`}>
                    {new Date(msg.created_at).toLocaleTimeString()}
                  </p>
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <div className="bg-white border-t border-gray-200 px-6 py-4">
            <form onSubmit={sendMessage} className="flex gap-2">
              <input
                type="text"
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                placeholder="Type a message..."
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
              >
                Send
              </button>
            </form>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex items-center justify-center text-gray-500">
          <p>Select a conversation to start messaging</p>
        </div>
      )}
    </div>
  );
}
