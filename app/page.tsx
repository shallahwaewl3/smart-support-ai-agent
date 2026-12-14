'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport } from 'ai';
import { AppHeader } from '@/app/components/AppHeader';
import { ChatPanel } from '@/app/components/ChatPanel';
import { AdminPanel, type NewOrderPayload } from '@/app/components/AdminPanel';
import { dict, type Lang, type Theme, type MobileTab } from '@/lib/i18n';
import type { Order, Ticket, Appointment, ApprovalRequest } from '@/lib/store';
import {
  DEFAULT_KB_AR,
  DEFAULT_KB_EN,
  DEFAULT_STORE_NAME_AR,
  DEFAULT_STORE_NAME_EN,
} from '@/lib/store';

function createSessionId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `sess_${Date.now().toString(36)}_${rand}`;
}

export default function SupportAgentDashboard() {
  const [lang, setLang] = useState<Lang>('ar');
  const [theme, setTheme] = useState<Theme>('light');
  const [mobileTab, setMobileTab] = useState<MobileTab>('chat');
  const [sessionId, setSessionId] = useState<string>('');
  const [uploaderKey, setUploaderKey] = useState(0);
  const [resettingDemo, setResettingDemo] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const t = dict[lang];
  const isRtl = lang === 'ar';

  const [input, setInput] = useState('');
  const [storeNameAr, setStoreNameAr] = useState(DEFAULT_STORE_NAME_AR);
  const [storeNameEn, setStoreNameEn] = useState(DEFAULT_STORE_NAME_EN);
  const [savingStoreName, setSavingStoreName] = useState(false);
  const [savedStoreNameSuccess, setSavedStoreNameSuccess] = useState(false);
  const [knowledgeBaseAr, setKnowledgeBaseAr] = useState(DEFAULT_KB_AR);
  const [knowledgeBaseEn, setKnowledgeBaseEn] = useState(DEFAULT_KB_EN);
  const [orders, setOrders] = useState<Order[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const activeStoreName = lang === 'en' ? storeNameEn : storeNameAr;
  const setActiveStoreName = (val: string) => {
    if (lang === 'en') {
      setStoreNameEn(val);
    } else {
      setStoreNameAr(val);
    }
  };

  const fetchDashboardData = useCallback(async (activeSid?: string) => {
    const sid = activeSid || sessionId;
    if (!sid) return;
    try {
      const res = await fetch('/api/agent', {
        cache: 'no-store',
        headers: { 'x-session-id': sid },
      });
      const data = await res.json();
      if (typeof data.storeNameAr === 'string') setStoreNameAr(data.storeNameAr);
      if (typeof data.storeNameEn === 'string') setStoreNameEn(data.storeNameEn);
      if (typeof data.knowledgeBaseAr === 'string') {
        setKnowledgeBaseAr(
          /(?:Ø.|Ù.){3,}/.test(data.knowledgeBaseAr) ? DEFAULT_KB_AR : data.knowledgeBaseAr
        );
      }
      if (typeof data.knowledgeBaseEn === 'string') setKnowledgeBaseEn(data.knowledgeBaseEn);
      setOrders(data.orders || []);
      setTickets(data.tickets || []);
      setAppointments(data.appointments || []);
      setApprovals(data.approvals || []);
    } catch (err) {
      console.error('Failed to fetch dashboard data:', err);
    }
  }, [sessionId]);

  const chatTransport = useMemo(
    () =>
      new DefaultChatTransport({
        api: '/api/agent',
        headers: sessionId ? { 'x-session-id': sessionId } : undefined,
      }),
    [sessionId]
  );

  const { messages, setMessages, sendMessage, status, error } = useChat({
    id: `chat-${lang}`,
    transport: chatTransport,
    onFinish: () => {
      void fetchDashboardData();
    },
  });
  const isBusy = status === 'submitted' || status === 'streaming';

  const activeKnowledgeBase = lang === 'en' ? knowledgeBaseEn : knowledgeBaseAr;
  const setActiveKnowledgeBase = (val: string) => {
    if (lang === 'en') {
      setKnowledgeBaseEn(val);
    } else {
      setKnowledgeBaseAr(val);
    }
  };

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const savedLang = localStorage.getItem('ft_lang');
        if (savedLang === 'ar' || savedLang === 'en') setLang(savedLang);
        const savedTheme = localStorage.getItem('ft_theme');
        if (savedTheme === 'light' || savedTheme === 'dark') setTheme(savedTheme);

        let sid = localStorage.getItem('ft_session_id');
        if (!sid || !/^[a-zA-Z0-9_-]{4,48}$/.test(sid)) {
          sid = createSessionId();
          localStorage.setItem('ft_session_id', sid);
        }
        setSessionId(sid);
      } catch {
        setSessionId(createSessionId());
      } finally {
        setHydrated(true);
      }
    });
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    queueMicrotask(() => {
      try {
        const savedMsgs = localStorage.getItem(`ft_chat_${lang}`);
        if (savedMsgs) {
          const parsed = JSON.parse(savedMsgs);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setMessages(parsed);
          }
        }
      } catch {
        // ignore
      }
    });
  }, [lang, hydrated, setMessages]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(`ft_chat_${lang}`, JSON.stringify(messages));
    } catch {
      // ignore
    }
  }, [messages, lang, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    document.documentElement.lang = lang;
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
    document.title = activeStoreName || t.appName;
    try {
      localStorage.setItem('ft_lang', lang);
    } catch {
      // ignore
    }
  }, [lang, isRtl, activeStoreName, t.appName, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('ft_theme', theme);
    } catch {
      // ignore
    }
  }, [theme, hydrated]);

  useEffect(() => {
    if (!sessionId) return;
    let active = true;
    fetch('/api/agent', {
      cache: 'no-store',
      headers: { 'x-session-id': sessionId },
    })
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (typeof data.storeNameAr === 'string') setStoreNameAr(data.storeNameAr);
        if (typeof data.storeNameEn === 'string') setStoreNameEn(data.storeNameEn);
        if (typeof data.knowledgeBaseAr === 'string') {
          setKnowledgeBaseAr(
            /(?:Ø.|Ù.){3,}/.test(data.knowledgeBaseAr) ? DEFAULT_KB_AR : data.knowledgeBaseAr
          );
        }
        if (typeof data.knowledgeBaseEn === 'string') setKnowledgeBaseEn(data.knowledgeBaseEn);
        setOrders(data.orders || []);
        setTickets(data.tickets || []);
        setAppointments(data.appointments || []);
        setApprovals(data.approvals || []);
      })
      .catch((err) => console.error('Failed to fetch dashboard data:', err));
    return () => {
      active = false;
    };
  }, [sessionId]);

  const handleSaveStoreName = async () => {
    if (!sessionId || !activeStoreName.trim()) return;
    setSavingStoreName(true);
    setSavedStoreNameSuccess(false);
    try {
      const payload =
        lang === 'en'
          ? { lang, storeNameEn: storeNameEn.trim() }
          : { lang, storeNameAr: storeNameAr.trim() };
      const res = await fetch('/api/agent', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-session-id': sessionId,
        },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setSavedStoreNameSuccess(true);
        setTimeout(() => setSavedStoreNameSuccess(false), 2500);
      }
    } finally {
      setSavingStoreName(false);
    }
  };

  const handleSavePolicy = async (customText?: string) => {
    if (!sessionId) return;
    const textToSave = customText ?? activeKnowledgeBase;
    setSavingPolicy(true);
    setSavedSuccess(false);
    try {
      const res = await fetch('/api/agent', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-session-id': sessionId,
        },
        body: JSON.stringify({ lang, knowledgeBase: textToSave }),
      });
      if (res.ok) {
        if (customText !== undefined) {
          setActiveKnowledgeBase(customText);
        }
        setSavedSuccess(true);
        setTimeout(() => setSavedSuccess(false), 2500);
      }
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleAddOrder = async (payload: NewOrderPayload): Promise<boolean> => {
    if (!sessionId) return false;
    try {
      const res = await fetch('/api/agent/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session-id': sessionId,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok && data.orders) {
        setOrders(data.orders);
        return true;
      }
      return false;
    } catch (err) {
      console.error('Failed to add order:', err);
      return false;
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    if (!sessionId) return;
    try {
      const res = await fetch(`/api/agent/orders?id=${encodeURIComponent(orderId)}`, {
        method: 'DELETE',
        headers: { 'x-session-id': sessionId },
      });
      const data = await res.json();
      if (data.orders) setOrders(data.orders);
    } catch (err) {
      console.error('Failed to delete order:', err);
    }
  };

  const handleResolveApproval = async (approvalId: string, decision: 'approved' | 'rejected') => {
    if (!sessionId) return;
    try {
      const res = await fetch('/api/agent', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-session-id': sessionId,
        },
        body: JSON.stringify({ approvalId, decision }),
      });
      const data = await res.json();
      if (data.orders) setOrders(data.orders);
      if (data.approvals) setApprovals(data.approvals);
    } catch (err) {
      console.error('Failed to resolve approval:', err);
    }
  };

  const handleResetWorkspace = async (mode: 'empty' | 'demo') => {
    if (!sessionId || resettingDemo) return;
    setResettingDemo(true);
    try {
      const res = await fetch(`/api/agent?mode=${mode}`, {
        method: 'DELETE',
        headers: { 'x-session-id': sessionId },
      });
      const data = await res.json();
      setStoreNameAr(data.storeNameAr ?? DEFAULT_STORE_NAME_AR);
      setStoreNameEn(data.storeNameEn ?? DEFAULT_STORE_NAME_EN);
      setKnowledgeBaseAr(data.knowledgeBaseAr ?? '');
      setKnowledgeBaseEn(data.knowledgeBaseEn ?? '');
      setOrders(data.orders || []);
      setTickets([]);
      setAppointments([]);
      setApprovals([]);
      setMessages([]);
      try {
        localStorage.removeItem('ft_chat_ar');
        localStorage.removeItem('ft_chat_en');
        localStorage.removeItem('ft_upload_feedback');
      } catch {
        // ignore
      }
      setUploaderKey((k) => k + 1);
    } catch (err) {
      console.error('Failed to reset workspace:', err);
    } finally {
      setResettingDemo(false);
    }
  };

  const dispatchChatMessage = (text: string) => {
    if (!text.trim() || isBusy || !sessionId) return;
    setMobileTab('chat');
    sendMessage({ text }, { body: { lang, sessionId } });
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isBusy) return;
    dispatchChatMessage(input);
    setInput('');
  };

  const handleClearChat = () => {
    setMessages([]);
    try {
      localStorage.removeItem(`ft_chat_${lang}`);
    } catch {
      // ignore
    }
  };

  const pendingApprovalsCount = approvals.filter((a) => a.status === 'pending').length;
  const totalNotifications = pendingApprovalsCount + tickets.length + appointments.length;
  const isWorkspaceEmpty =
    orders.length === 0 && !knowledgeBaseAr.trim() && !knowledgeBaseEn.trim();

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="min-h-dvh lg:h-dvh lg:overflow-hidden flex flex-col bg-[var(--bg-page)] text-[var(--text-primary)]"
    >
      <AppHeader
        lang={lang}
        setLang={setLang}
        theme={theme}
        setTheme={setTheme}
        mobileTab={mobileTab}
        setMobileTab={setMobileTab}
        t={t}
        storeName={activeStoreName}
        isWorkspaceEmpty={isWorkspaceEmpty}
        messagesCount={messages.length}
        totalNotifications={totalNotifications}
        pendingApprovalsCount={pendingApprovalsCount}
        onResetWorkspace={handleResetWorkspace}
        resettingDemo={resettingDemo}
      />

      <main className="flex-1 w-full p-3 sm:p-5 lg:p-6 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 lg:h-[calc(100dvh-4rem)] lg:overflow-hidden">
        <ChatPanel
          mobileTab={mobileTab}
          t={t}
          messages={messages}
          onClearChat={handleClearChat}
          input={input}
          setInput={setInput}
          onSend={handleSend}
          onQuickPrompt={dispatchChatMessage}
          isBusy={isBusy}
          error={error}
        />

        <AdminPanel
          lang={lang}
          theme={theme}
          mobileTab={mobileTab}
          sessionId={sessionId}
          uploaderKey={uploaderKey}
          t={t}
          storeName={activeStoreName}
          setStoreName={setActiveStoreName}
          onSaveStoreName={handleSaveStoreName}
          savingStoreName={savingStoreName}
          savedStoreNameSuccess={savedStoreNameSuccess}
          orders={orders}
          tickets={tickets}
          appointments={appointments}
          approvals={approvals}
          activeKnowledgeBase={activeKnowledgeBase}
          setActiveKnowledgeBase={setActiveKnowledgeBase}
          onUploadedKnowledge={(res) => {
            setKnowledgeBaseAr(res.knowledgeBaseAr);
            setKnowledgeBaseEn(res.knowledgeBaseEn);
          }}
          onRefresh={() => fetchDashboardData()}
          onResolveApproval={handleResolveApproval}
          onSavePolicy={handleSavePolicy}
          savingPolicy={savingPolicy}
          savedSuccess={savedSuccess}
          onInquireOrder={(orderId) =>
            dispatchChatMessage(
              lang === 'ar'
                ? `أين وصل طلبي رقم ${orderId}؟`
                : `What is the status of order ${orderId}?`
            )
          }
          onAddOrder={handleAddOrder}
          onDeleteOrder={handleDeleteOrder}
          onLoadDemo={() => handleResetWorkspace('demo')}
          isBusy={isBusy}
        />
      </main>
    </div>
  );
}
