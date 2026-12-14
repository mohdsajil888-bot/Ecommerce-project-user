import { useEffect, useState } from "react";
import { Mail, RefreshCw } from "lucide-react";
import { apiRequest } from "../../services/api";
import { adminNotify } from "../utils/adminNotifications";

export default function AdminMessages() {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [updatingId, setUpdatingId] = useState(null);
  const [showAllMessages, setShowAllMessages] = useState(false);
  const [expandedMessageId, setExpandedMessageId] = useState(null);

  useEffect(() => {
    let active = true;

    const loadInitialMessages = async () => {
      try {
        const data = await apiRequest("/messages?_sort=createdAt&_order=desc");
        if (active) {
          setMessages(Array.isArray(data) ? data : []);
          setLoadError("");
        }
      } catch (error) {
        if (active) {
          setLoadError(error.message || "Could not load messages.");
          adminNotify.error(error.message || "Could not load messages.");
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadInitialMessages();
    return () => {
      active = false;
    };
  }, []);

  const loadMessages = async () => {
    setLoading(true);
    try {
      const data = await apiRequest("/messages?_sort=createdAt&_order=desc");
      setMessages(Array.isArray(data) ? data : []);
      setLoadError("");
    } catch (error) {
      setLoadError(error.message || "Could not load messages.");
      adminNotify.error(error.message || "Could not load messages.");
    } finally {
      setLoading(false);
    }
  };

  const markAsRead = async (message) => {
    setUpdatingId(message.id);
    try {
      await apiRequest(`/messages/${encodeURIComponent(message.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "read" }),
      });
      setMessages((previous) =>
        previous.map((item) =>
          String(item.id) === String(message.id)
            ? { ...item, status: "read" }
            : item
        )
      );
      adminNotify.success("Message marked as read.");
    } catch (error) {
      adminNotify.error(error.message || "Could not update message.");
    } finally {
      setUpdatingId(null);
    }
  };

  const unreadCount = messages.filter((message) => message.status !== "read").length;
  const visibleMessages = showAllMessages ? messages : messages.slice(0, 3);

  return (
    <section className="overflow-hidden rounded-2xl border border-white/10 border-l-4 border-l-amber-500 bg-[#1b130e]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-4 sm:px-5">
        <div className="flex items-center gap-3">
          <Mail size={19} className="text-amber-400" />
          <div>
            <h2 className="font-semibold">Customer messages</h2>
            <p className="mt-0.5 text-xs text-stone-500">
              {messages.length} total
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {!loading && (
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                unreadCount > 0
                  ? "bg-amber-500 text-black"
                  : "bg-white/10 text-stone-300"
              }`}
            >
              {unreadCount} unread
            </span>
          )}
          <button
            type="button"
            onClick={loadMessages}
            disabled={loading}
            aria-label="Refresh messages"
            title="Refresh messages"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-stone-300 transition hover:bg-white/10 disabled:opacity-50"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </header>

      <div>
        {loading ? (
          <p className="px-5 py-4 text-sm text-stone-400">
            Loading messages...
          </p>
        ) : loadError ? (
          <p role="alert" className="px-5 py-4 text-sm text-red-300">
            {loadError}
          </p>
        ) : messages.length ? (
          <>
            <div className="divide-y divide-white/5">
              {visibleMessages.map((message) => {
                const isExpanded = String(expandedMessageId) === String(message.id);

                return (
                  <article
                    key={message.id}
                    className={`px-4 py-3 transition sm:px-5 ${
                      message.status === "read"
                        ? "bg-transparent"
                        : "bg-amber-500/[0.035]"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`mt-2 h-2 w-2 shrink-0 rounded-full ${
                          message.status === "read" ? "bg-stone-600" : "bg-amber-400"
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedMessageId(isExpanded ? null : message.id)
                            }
                            className="text-left text-sm font-medium text-stone-100 hover:text-amber-300"
                          >
                            {message.subject || "(No subject)"}
                          </button>
                          <span className="text-xs text-stone-500">
                            {message.createdAt
                              ? new Date(message.createdAt).toLocaleString()
                              : "Date unavailable"}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-stone-400">
                          {message.name || "Customer"}
                          {message.email ? ` · ${message.email}` : ""}
                        </p>
                        <p
                          className={`mt-2 text-sm leading-5 text-stone-300 ${
                            isExpanded ? "whitespace-pre-wrap" : "line-clamp-1"
                          }`}
                        >
                          {message.message}
                        </p>
                      </div>
                      {message.status !== "read" && (
                        <button
                          type="button"
                          onClick={() => markAsRead(message)}
                          disabled={updatingId === message.id}
                          className="shrink-0 rounded-lg border border-amber-500/20 px-2.5 py-1.5 text-xs font-medium text-amber-300 transition hover:bg-amber-500/10 disabled:opacity-50"
                        >
                          {updatingId === message.id ? "Saving..." : "Mark read"}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
            <footer className="flex items-center justify-between border-t border-white/10 px-4 py-2.5 sm:px-5">
              <p className="text-xs text-stone-500">
                Showing {visibleMessages.length} of {messages.length}
              </p>
              {messages.length > 3 && (
                <button
                  type="button"
                  onClick={() => setShowAllMessages((showing) => !showing)}
                  className="rounded-lg px-3 py-1.5 text-xs font-medium text-amber-300 transition hover:bg-amber-500/10"
                >
                  {showAllMessages ? "Show fewer" : `View all ${messages.length}`}
                </button>
              )}
            </footer>
          </>
        ) : (
          <div className="px-5 py-5">
            <p className="text-sm font-medium text-stone-300">You’re all caught up</p>
            <p className="mt-1 text-xs text-stone-500">
              Messages sent through the Contact page will appear here.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
