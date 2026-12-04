'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Bot, Send, Package, ShieldCheck, ChevronDown, MessageSquare } from 'lucide-react';
import { SupportMessage } from '@/lib/types';

interface Props {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  currentCartCount: number;
}

export default function CustomerSupportChat({ isOpen, setIsOpen, currentCartCount }: Props) {
  const [messages, setMessages] = useState<SupportMessage[]>([
    {
      id: 'welcome',
      sender: 'ai',
      text: 'Hello. I can help you check product stock, shipping policies, or look up an order status using your Order ID and checkout email.',
      timestamp: 'Now',
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [lookupEmail, setLookupEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  const handleSendMessage = async (customText?: string) => {
    const textToSend = customText || inputText.trim();
    if (!textToSend || isLoading) return;

    const userMsg: SupportMessage = {
      id: `usr-${Date.now()}`,
      sender: 'user',
      text: textToSend,
      timestamp: 'Now',
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputText('');
    setIsLoading(true);

    try {
      const res = await fetch('/api/gemini/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userMessage: textToSend,
          customerEmailLookup: lookupEmail.trim() || undefined,
          history: messages.slice(-4).map((m) => ({ role: m.sender, content: m.text })),
          currentCart: { count: currentCartCount },
        }),
      });

      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          sender: 'ai',
          text: data.reply || 'Please provide your Order ID and checkout email for order tracking assistance.',
          timestamp: 'Now',
          orderCard: data.orderCard,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'ai',
          text: 'Support is temporarily unavailable. Please try again shortly.',
          timestamp: 'Now',
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {!isOpen ? (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="flex items-center gap-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-white font-medium px-4 py-2.5 min-h-[44px] rounded-full shadow-xl transition-colors cursor-pointer text-xs"
        >
          <MessageSquare className="w-4 h-4 text-emerald-400" />
          <span>Customer Support</span>
        </button>
      ) : (
        <div className="w-[340px] sm:w-[390px] h-[500px] bg-zinc-900 border border-zinc-800 rounded-xl shadow-2xl flex flex-col overflow-hidden text-zinc-100">
          {/* Header */}
          <div className="px-4 py-3 bg-zinc-950 border-b border-zinc-800 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center text-emerald-400">
                <Bot className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-semibold text-white">ApexBot Support</h4>
                <p className="text-[11px] text-zinc-400">Order lookup &amp; store policies</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-zinc-400 hover:text-white p-1 rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
              aria-label="Minimize support chat"
            >
              <ChevronDown className="w-5 h-5" />
            </button>
          </div>

          {/* Optional Email Verification Field for Order Lookups */}
          <div className="px-3.5 py-2 bg-zinc-950/60 border-b border-zinc-800">
            <input
              type="email"
              value={lookupEmail}
              onChange={(e) => setLookupEmail(e.target.value)}
              placeholder="Checkout email (required for order tracking lookup)"
              className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-[11px] text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex gap-2 ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-3.5 py-2.5 leading-relaxed ${
                    m.sender === 'user'
                      ? 'bg-emerald-500 text-zinc-950 font-medium'
                      : 'bg-zinc-800 text-zinc-200 border border-zinc-700'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{m.text}</p>

                  {m.orderCard && (
                    <div className="mt-2.5 p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-300 space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-white">
                        <span className="flex items-center gap-1">
                          <Package className="w-3.5 h-3.5 text-emerald-400" />
                          {m.orderCard.orderId}
                        </span>
                        <span className="text-emerald-400 uppercase text-[10px]">
                          {m.orderCard.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        Carrier: <span className="text-zinc-200">{m.orderCard.carrier}</span>
                      </div>
                      <div className="text-[11px] text-zinc-400 font-mono">
                        Tracking: <span className="text-emerald-300">{m.orderCard.trackingNumber}</span>
                      </div>
                      <div className="text-[10px] text-zinc-400 flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3 text-emerald-400" />
                        <span>{m.orderCard.eta}</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {isLoading && (
              <div className="text-zinc-400 text-[11px]">Checking records...</div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="p-3 bg-zinc-950 border-t border-zinc-800 flex items-center gap-2"
          >
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Ask about products, returns, or ORD-..."
              className="flex-1 bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              disabled={isLoading || !inputText.trim()}
              className="p-2 rounded-lg bg-emerald-500 text-zinc-950 hover:bg-emerald-400 disabled:opacity-40 transition-colors cursor-pointer"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
