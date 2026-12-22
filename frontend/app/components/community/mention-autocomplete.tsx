import React, { useState, useEffect } from "react";
import { API_URL } from "../../lib/api";
import { authenticatedFetch as fetch } from "../../lib/auth-utils";

interface User {
  id: number;
  name: string;
}

interface MentionAutocompleteProps {
  onSelect: (userId: number, userName: string) => void;
  textValue: string;
  cursorPosition: number;
}

export function MentionAutocomplete({
  onSelect,
  textValue,
  cursorPosition,
}: MentionAutocompleteProps) {
  const [suggestions, setSuggestions] = useState<User[]>([]);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    // Get text before cursor to find @mention
    const textBeforeCursor = textValue.slice(0, cursorPosition);
    const lastAtSymbol = textBeforeCursor.lastIndexOf("@");

    if (lastAtSymbol === -1) {
      setIsOpen(false);
      return;
    }

    const queryText = textBeforeCursor.slice(lastAtSymbol + 1);

    if (queryText.length < 1) {
      setIsOpen(false);
      return;
    }

    // Fetch suggestions
    fetchSuggestions(queryText);
    setIsOpen(true);
  }, [textValue, cursorPosition]);

  async function fetchSuggestions(query: string) {
    try {
      const res = await fetch(
        `${API_URL}/api/social/mentions/autocomplete/${encodeURIComponent(query)}`,
        { credentials: "include" }
      );
      const data = await res.json();
      setSuggestions(data.suggestions || []);
    } catch (error) {
      console.error("Error fetching suggestions:", error);
    }
  }

  if (!isOpen || suggestions.length === 0) {
    return null;
  }

  return (
    <div className="absolute bottom-12 left-0 bg-white border border-gray-300 rounded shadow-lg z-10 w-full max-w-xs">
      <div className="max-h-40 overflow-y-auto">
        {suggestions.map((user) => (
          <button
            key={user.id}
            onClick={() => {
              onSelect(user.id, user.name);
              setIsOpen(false);
            }}
            className="w-full text-left px-4 py-2 hover:bg-blue-50 flex items-center gap-2"
          >
            <span className="w-6 h-6 bg-blue-200 rounded-full flex items-center justify-center text-xs font-semibold">
              {user.name.charAt(0).toUpperCase()}
            </span>
            <span>{user.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
