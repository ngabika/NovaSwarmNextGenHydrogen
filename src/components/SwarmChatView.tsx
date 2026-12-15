import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Check,
  CheckSquare,
  Code2,
  Copy,
  Eye,
  FileAudio,
  FolderPlus,
  GitBranch,
  ImagePlus,
  Lightbulb,
  Mic,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  Slash,
  Sparkles,
  Square,
  StopCircle,
  Trash2,
  Users,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import type {
  Agent,
  ChatThread,
  ExecutionPreset,
  IdeaItem,
  IdeaStatus,
  KanbanCard,
  KanbanPriority,
  KanbanStatus,
  LanguageCode,
  MediaArtifact,
  MessageAttachment,
  PromptTemplate,
  SessionIsolationMode,
  Settings,
  UnifiedMessage,
} from '../../shared/types';
import { speakBrowserTts, SUPPORTED_LANGUAGES, useLocale } from '../locales/translations';
import { getImageGenerationAvailability } from './settings/mediaAvailability';
import { SwarmChatViewSection1 } from './SwarmChatView/SwarmChatViewSection1';
import { SwarmChatViewSection2 } from './SwarmChatView/SwarmChatViewSection2';
import { SwarmChatViewPart1 } from './SwarmChatView/SwarmChatViewPart1';
import { SwarmChatViewPart2 } from './SwarmChatView/SwarmChatViewPart2';

interface Props {
  language?: LanguageCode;
  agents: Agent[];
  threads: ChatThread[];
  messages: UnifiedMessage[];
  kanban: KanbanCard[];
  ideas: IdeaItem[];
  promptTemplates: PromptTemplate[];
  artifacts: MediaArtifact[];
  settings: Settings;
  externalDraft?: { text: string; nonce: number } | null;
  requestedSubTab?: { id: string; nonce: number } | null;
  onNavigate?: (tab: string, subTab?: string) => void;
  onRefreshState: () => Promise<void>;
}

export const SwarmChatView: React.FC<Props> = ({
  language,
  agents,
  threads,
  messages,
  kanban,
  ideas,
  promptTemplates,
  artifacts,
  settings,
  externalDraft,
  requestedSubTab,
  onNavigate,
  onRefreshState,
}) => {
  const { lang, t, tx, intlLocale } = useLocale();
  const activeLang = language || lang;
  const [selectedThreadId, setSelectedThreadId] = useState<string>(threads[0]?.id || 'thread-main');
  const [viewMode, setViewMode] = useState<'summary' | 'team'>('summary');
  const [rightTab, setRightTab] = useState<'kanban' | 'ideas' | 'artifacts'>('kanban');
  const [activeCard, setActiveCard] = useState<'quota' | 'smarthome' | 'morning' | null>(null);
  const [cardLoading, setCardLoading] = useState(false);
  const [cardError, setCardError] = useState<string | null>(null);
  const [quotaData, setQuotaData] = useState<{
    dailySpendUsd: number;
    dailyLimitUsd: number;
    projectedMonthlyUsd: number;
    monthlyAlertThresholdUsd: number;
    alertTriggered: boolean;
  } | null>(null);
  const [lanDevices, setLanDevices] = useState<
    Array<{
      id: string;
      name: string;
      ip: string;
      adapter: string;
      reachable: boolean;
      protocol: string;
    }>
  >([]);
  const [morningData, setMorningData] = useState<{
    summary: string;
    completedCount: number;
    pendingDecisions: number;
    createdAt?: string;
  } | null>(null);
  const [doctorMsg, setDoctorMsg] = useState<string | null>(null);
  const [targetAgentId, setTargetAgentId] = useState<string>('');
  const [preset, setPreset] = useState<ExecutionPreset>(settings.defaultPreset || 'fast');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [streamingText, setStreamingText] = useState<string>('');
  const [councilRunning, setCouncilRunning] = useState(false);
  const [listening, setListening] = useState(false);
  const [continuousVoice, setContinuousVoice] = useState<boolean>(
    Boolean(settings.continuousVoiceMode)
  );
  const [usedVoiceInput, setUsedVoiceInput] = useState(false);
  const [attachments, setAttachments] = useState<MessageAttachment[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Prompt templates (M10)
  const [showTplDrawer, setShowTplDrawer] = useState(false);
  const [tplTitle, setTplTitle] = useState('');
  const [tplCmd, setTplCmd] = useState('');
  const [tplBody, setTplBody] = useState('');

  // Media / Image Generation & Artifacts (Ú4, Ú18, Ú20)
  const [imgBusy, setImgBusy] = useState(false);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [selectedArtifactId, setSelectedArtifactId] = useState<string | null>(
    artifacts[0]?.id || null
  );

  // Kanban & Worker state
  const [workerRunning, setWorkerRunning] = useState(false);
  const [workerMsg, setWorkerMsg] = useState<string | null>(null);
  const [newThreadTitle, setNewThreadTitle] = useState('');
  const [newThreadFolder, setNewThreadFolder] = useState(tx('Általános'));
  const [newThreadIsolation, setNewThreadIsolation] = useState<SessionIsolationMode>('sandboxed');

  const [newCardTitle, setNewCardTitle] = useState('');
  const [newCardDesc, setNewCardDesc] = useState('');
  const [newCardPriority, setNewCardPriority] = useState<KanbanPriority>('medium');
  const [newCardBlockedBy, setNewCardBlockedBy] = useState<string>('');
  const [newCardSprint, setNewCardSprint] = useState('');
  const [newCardEstMins, setNewCardEstMins] = useState('');
  const [swimlane, setSwimlane] = useState<'none' | 'priority' | 'assignee'>('none');
  const [showArchived, setShowArchived] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [regenerating, setRegenerating] = useState(false);
  const [redTeamBusyId, setRedTeamBusyId] = useState<string | null>(null);
  const [previewOpenIds, setPreviewOpenIds] = useState<Record<string, boolean>>({});

  // Ötletláda (IdeaBox) state
  const [ideaTitle, setIdeaTitle] = useState('');
  const [ideaDesc, setIdeaDesc] = useState('');
  const [ideaImpact, setIdeaImpact] = useState(4);
  const [ideaEffort, setIdeaEffort] = useState(2);
  const [ideaFilter, setIdeaFilter] = useState<'active' | 'kanban' | 'rejected'>('active');
  const [expandedIdeaId, setExpandedIdeaId] = useState<string | null>(null);
  const [ideaComment, setIdeaComment] = useState('');

  useEffect(() => {
    if (externalDraft?.text) {
      setInput(externalDraft.text);
    }
  }, [externalDraft]);

  useEffect(() => {
    if (!requestedSubTab?.id) return;
    if (
      requestedSubTab.id === 'kanban' ||
      requestedSubTab.id === 'ideas' ||
      requestedSubTab.id === 'artifacts'
    ) {
      setRightTab(requestedSubTab.id);
    }
  }, [requestedSubTab]);

  const openActionCard = async (card: 'quota' | 'smarthome' | 'morning') => {
    if (activeCard === card) {
      setActiveCard(null);
      return;
    }
    setActiveCard(card);
    setCardError(null);
    setCardLoading(true);
    try {
      if (card === 'quota') {
        const res = await fetch('/api/gateway/projection');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const d = await res.json();
        setQuotaData(d);
      } else if (card === 'smarthome') {
        const res = await fetch('/api/network/devices');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const d = (await res.json()) as { devices?: typeof lanDevices };
        setLanDevices(d.devices || []);
      } else if (card === 'morning') {
        const res = await fetch('/api/nightshift/morning-report');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const d = (await res.json()) as {
          report?: {
            summary: string;
            completedCount: number;
            pendingDecisions: number;
            createdAt?: string;
          } | null;
        };
        setMorningData(d.report || null);
      }
    } catch (e) {
      setCardError(e instanceof Error ? e.message : tx('Betöltési hiba'));
    } finally {
      setCardLoading(false);
    }
  };

  useEffect(() => {
    if (!selectedArtifactId && artifacts.length > 0) {
      setSelectedArtifactId(artifacts[0].id);
    }
  }, [artifacts, selectedArtifactId]);

  const userAgents = useMemo(() => agents.filter((a) => !a.isSupervisor), [agents]);

  const threadMessages = useMemo(() => {
    const inThread = messages.filter((m) => m.threadId === selectedThreadId);
    if (viewMode === 'summary') {
      return inThread.filter((m) => m.channel !== 'swarm_internal');
    }
    return inThread;
  }, [messages, selectedThreadId, viewMode]);

  const slashSuggestions = useMemo(() => {
    if (!input.startsWith('/')) return [];
    const q = input.toLowerCase();
    return promptTemplates.filter(
      (t) => t.command.toLowerCase().includes(q) || t.title.toLowerCase().includes(q.slice(1))
    );
  }, [input, promptTemplates]);

  const attachImageFile = (file: File) => {
    if (!file.type.startsWith('image/') || file.size > 6 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) return;
      const base64 = result.slice(commaIdx + 1);
      setAttachments((prev) => [
        ...prev,
        {
          kind: 'image',
          mimeType: file.type || 'image/png',
          dataBase64: base64,
          name: file.name,
        },
      ]);
    };
    reader.readAsDataURL(file);
  };

  const handleAudioUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) return;
      const base64 = result.slice(commaIdx + 1);
      setMediaNotice(tx('Hanganyag átírása folyamatban...'));
      try {
        const res = await fetch('/api/media/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mimeType: file.type || 'audio/webm',
            dataBase64: base64,
            languageHint: activeLang,
          }),
        });
        const data = (await res.json()) as { text?: string; error?: string };
        if (data.text) {
          setInput((prev) => (prev ? `${prev} ${data.text}` : data.text || ''));
          setUsedVoiceInput(true);
          setMediaNotice(tx('Hang átírva a szövegmezőbe.'));
        } else {
          setMediaNotice(data.error || tx('Hangátírás sikertelen.'));
        }
      } catch (err) {
        setMediaNotice(err instanceof Error ? err.message : tx('Hálózati hiba'));
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) attachImageFile(f);
      }
    }
  };

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaChunksRef = useRef<Blob[]>([]);

  const handleVoiceDictate = async () => {
    if (settings.voiceControlEnabled === false) {
      setMediaNotice(tx('Hangvezérlés ki van kapcsolva a Beállításokban.'));
      return;
    }

    if (listening && mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      setListening(false);
      return;
    }

    const SpeechRec =
      (
        window as unknown as {
          SpeechRecognition?: new () => any;
          webkitSpeechRecognition?: new () => any;
        }
      ).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition;

    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.lang =
          SUPPORTED_LANGUAGES.find((l) => l.code === activeLang)?.speechLocale || intlLocale;
        rec.interimResults = false;
        setListening(true);
        rec.onresult = (ev: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => {
          const text = ev.results?.[0]?.[0]?.transcript;
          if (text) {
            setInput((prev) => (prev ? `${prev} ${text}` : text));
            setUsedVoiceInput(true);
          }
          setListening(false);
        };
        rec.onerror = () => {
          setListening(false);
          if (!window.isSecureContext) {
            setMediaNotice(
              tx(
                'Mikrofon sima HTTP LAN-on blokkolva lehet a böngészőben; használj hangfájl feltöltést, localhost-ot vagy Tailscale/SSH tunnelt.'
              )
            );
          }
        };
        rec.onend = () => setListening(false);
        rec.start();
        return;
      } catch {
        setListening(false);
      }
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setMediaNotice(
        !window.isSecureContext
          ? tx(
              'Mikrofon sima HTTP LAN-on blokkolva lehet a böngészőben; használj hangfájl feltöltést, localhost-ot vagy Tailscale/SSH tunnelt.'
            )
          : tx('Mikrofon hozzáférés megtagadva vagy nem elérhető.')
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      mediaChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) mediaChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(mediaChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const file = new File([blob], 'voice.webm', { type: blob.type || 'audio/webm' });
        handleAudioUpload(file);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setListening(true);
      setMediaNotice(tx('Hangrögzítés folyamatban (kattints a leállításhoz)...'));
    } catch {
      setListening(false);
      setMediaNotice(
        !window.isSecureContext
          ? tx(
              'Mikrofon sima HTTP LAN-on blokkolva lehet a böngészőben; használj hangfájl feltöltést, localhost-ot vagy Tailscale/SSH tunnelt.'
            )
          : tx('Mikrofon hozzáférés megtagadva vagy nem elérhető.')
      );
    }
  };

  // Ú45: Hands-free wake-word listener when enabled in Settings
  useEffect(() => {
    if (!settings.wakeWordEnabled || listening) return;
    const SpeechRec =
      (
        window as unknown as {
          SpeechRecognition?: new () => any;
          webkitSpeechRecognition?: new () => any;
        }
      ).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition;
    if (!SpeechRec) return;

    let cancelled = false;
    const rec = new SpeechRec();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = SUPPORTED_LANGUAGES.find((l) => l.code === activeLang)?.speechLocale || intlLocale;
    const wakePhrase = (settings.wakeWordPhrase || 'szia nova').toLowerCase();

    rec.onresult = (ev: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => {
      const len = ev.results?.length || 0;
      if (len === 0) return;
      const phrase = (ev.results?.[len - 1]?.[0]?.transcript || '').toLowerCase();
      if (phrase.includes(wakePhrase)) {
        const after = phrase.split(wakePhrase).slice(1).join(' ').trim();
        if (after) {
          setInput(after);
          setUsedVoiceInput(true);
        } else {
          rec.stop();
          void handleVoiceDictate();
        }
      }
    };
    rec.onend = () => {
      if (!cancelled && settings.wakeWordEnabled) {
        try {
          rec.start();
        } catch {
          // ignore already started / permission denied
        }
      }
    };
    try {
      rec.start();
    } catch {
      // browser blocked auto-mic without gesture
    }
    return () => {
      cancelled = true;
      try {
        rec.stop();
      } catch {
        // ignore
      }
    };
  }, [settings.wakeWordEnabled, settings.wakeWordPhrase, activeLang, intlLocale, listening]);

  const handleSendStream = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!input.trim() && attachments.length === 0) || sending) return;
    const wasVoice = usedVoiceInput;
    const outboundAttachments = [...attachments];
    const promptText = input.trim() || tx('Elemezd a mellékelt képet.');
    setSending(true);
    setStreamingText('');
    setInput('');
    setAttachments([]);
    setUsedVoiceInput(false);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          threadId: selectedThreadId,
          content: promptText,
          targetAgentId: targetAgentId || null,
          preset,
          attachments: outboundAttachments.length > 0 ? outboundAttachments : undefined,
        }),
      });

      let replyData: { coordinatorReply?: UnifiedMessage } | null = null;
      if (res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let currentEvent = 'message';
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const rawLine of lines) {
            const line = rawLine.trimEnd();
            if (line.startsWith('event:')) {
              currentEvent = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              const jsonStr = line.slice(5).trim();
              if (!jsonStr) continue;
              try {
                const payload = JSON.parse(jsonStr) as {
                  delta?: string;
                  coordinatorReply?: UnifiedMessage;
                  error?: string;
                };
                if (currentEvent === 'delta' && payload.delta) {
                  setStreamingText((prev) => prev + payload.delta);
                } else if (currentEvent === 'done') {
                  replyData = payload;
                } else if (currentEvent === 'error' && payload.error) {
                  setMediaNotice(tx('Stream hiba: {0}', payload.error));
                }
              } catch {
                // ignore partial line
              }
            }
          }
        }
      }

      setStreamingText('');
      await onRefreshState();

      const finalText = replyData?.coordinatorReply?.content;
      if (settings.ttsEnabled && finalText) {
        const responder = agents.find((a) => a.id === replyData?.coordinatorReply?.senderId);
        const mode = responder?.voiceReplyMode || 'always';
        const shouldSpeak =
          continuousVoice || mode === 'always' || (mode === 'on_voice' && wasVoice);
        if (shouldSpeak) {
          speakBrowserTts(finalText, activeLang);
          if (continuousVoice) {
            setTimeout(() => void handleVoiceDictate(), 900);
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setMediaNotice(err instanceof Error ? err.message : tx('Küldési hiba'));
      }
    } finally {
      abortRef.current = null;
      setSending(false);
      setStreamingText('');
    }
  };

  const handleCouncil = async () => {
    if (!input.trim() || councilRunning || sending) return;
    setCouncilRunning(true);
    setMediaNotice(null);
    try {
      const res = await fetch('/api/chat/council', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          threadId: selectedThreadId,
          content: input.trim(),
          preset,
        }),
      });
      if (res.ok) {
        setInput('');
      } else {
        const d = (await res.json()) as { error?: string };
        setMediaNotice(d.error || tx('Konzilium hiba'));
      }
      await onRefreshState();
    } finally {
      setCouncilRunning(false);
    }
  };

  const handleRedTeam = async (targetMessageId: string) => {
    if (redTeamBusyId) return;
    setRedTeamBusyId(targetMessageId);
    setMediaNotice(null);
    try {
      const res = await fetch('/api/v3/chat/redteam', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ threadId: selectedThreadId, targetMessageId }),
      });
      if (!res.ok) {
        const d = (await res.json()) as { error?: string };
        setMediaNotice(d.error || tx('Red-Team elemzés hiba'));
      }
      await onRefreshState();
    } finally {
      setRedTeamBusyId(null);
    }
  };

  const handleRewind = async (messageId: string) => {
    const res = await fetch('/api/v3/chat/rewind', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ threadId: selectedThreadId, messageId }),
    });
    if (res.ok) {
      setMediaNotice(tx('Beszélgetés visszapörgetve ehhez az állapothoz.'));
      await onRefreshState();
    } else {
      const d = (await res.json()) as { error?: string };
      setMediaNotice(d.error || tx('Visszapörgetés hiba'));
    }
  };

  const handleGenerateImage = async () => {
    const prompt = input.trim();
    if (!prompt || imgBusy) return;
    setImgBusy(true);
    setMediaNotice(tx('Képgenerálás folyamatban...'));
    try {
      const res = await fetch('/api/media/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      });
      const data = (await res.json()) as { artifact?: MediaArtifact; error?: string };
      if (!res.ok || !data.artifact) {
        setMediaNotice(data.error || tx('Képgenerálás sikertelen'));
        return;
      }
      setMediaNotice(tx('Kép elkészült: {0}', data.artifact.title));
      setSelectedArtifactId(data.artifact.id);
      setRightTab('artifacts');
      await onRefreshState();
    } finally {
      setImgBusy(false);
    }
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplTitle.trim() || !tplCmd.trim() || !tplBody.trim()) return;
    await fetch('/api/templates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: tplTitle, command: tplCmd, body: tplBody }),
    });
    setTplTitle('');
    setTplCmd('');
    setTplBody('');
    await onRefreshState();
  };

  const handleRunKanbanWorker = async () => {
    setWorkerRunning(true);
    setWorkerMsg(null);
    try {
      const res = await fetch('/api/kanban/worker/run', { method: 'POST' });
      const data = (await res.json()) as {
        worked: boolean;
        reason?: string;
        cardId?: string;
        status?: string;
      };
      setWorkerMsg(
        data.worked
          ? tx('Feladat végrehajtva: {0} ({1})', data.cardId || '', data.status || tx('kész'))
          : data.reason || tx('Nincs várakozó feladat.')
      );
      await onRefreshState();
    } finally {
      setWorkerRunning(false);
    }
  };

  const handleCreateThread = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newThreadTitle.trim()) return;
    const res = await fetch('/api/threads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: newThreadTitle.trim(),
        folder: newThreadFolder.trim(),
        isolationMode: newThreadIsolation,
      }),
    });
    const data = (await res.json()) as { thread?: ChatThread };
    setNewThreadTitle('');
    if (data.thread) setSelectedThreadId(data.thread.id);
    await onRefreshState();
  };

  const handleAddCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCardTitle.trim()) return;
    await fetch('/api/kanban', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: newCardTitle.trim(),
        description: newCardDesc.trim(),
        status: 'todo',
        priority: newCardPriority,
        assignedAgentId: userAgents[0]?.id ?? null,
        blockedBy: newCardBlockedBy ? [newCardBlockedBy] : [],
        sprintName: newCardSprint.trim() || undefined,
        estimatedMinutes: newCardEstMins ? Number(newCardEstMins) : undefined,
      }),
    });
    setNewCardTitle('');
    setNewCardDesc('');
    setNewCardBlockedBy('');
    setNewCardSprint('');
    setNewCardEstMins('');
    await onRefreshState();
  };

  const handleMoveCard = async (id: string, status: KanbanStatus) => {
    await fetch(`/api/kanban/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    await onRefreshState();
  };

  const handleBindBranch = async (id: string) => {
    const res = await fetch(`/api/kanban/${id}/branch`, { method: 'POST' });
    const data = (await res.json()) as { branch?: string; message?: string };
    if (data.message) setWorkerMsg(data.message);
    await onRefreshState();
  };

  const handleToggleWorktree = async (card: KanbanCard) => {
    const res = await fetch(`/api/kanban/${card.id}/worktree`, {
      method: card.worktreePath ? 'DELETE' : 'POST',
    });
    const data = (await res.json()) as { message?: string; error?: string };
    setWorkerMsg(data.message || data.error || tx('Worktree frissítve.'));
    await onRefreshState();
  };

  const handleForkFromMessage = async (messageId: string) => {
    const res = await fetch('/api/chat/fork', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ threadId: selectedThreadId, messageId }),
    });
    const data = (await res.json()) as { thread?: ChatThread; error?: string };
    if (data.thread) {
      setSelectedThreadId(data.thread.id);
      setMediaNotice(tx('Új elágazó szál létrehozva: {0}', data.thread.title));
      await onRefreshState();
    } else if (data.error) {
      setMediaNotice(data.error);
    }
  };

  const handleRegenerateLast = async () => {
    if (regenerating || sending) return;
    setRegenerating(true);
    setMediaNotice(tx('Utolsó válasz újragenerálása...'));
    try {
      const res = await fetch('/api/chat/regenerate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ threadId: selectedThreadId, preset }),
      });
      const d = (await res.json()) as { error?: string };
      if (!res.ok) setMediaNotice(d.error || tx('Újragenerálás sikertelen.'));
      else setMediaNotice(tx('Utolsó válasz sikeresen újragenerálva.'));
      await onRefreshState();
    } finally {
      setRegenerating(false);
    }
  };

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      // clipboard blocked
    }
  };

  const handleAiBreakdown = async (id: string) => {
    await fetch(`/api/kanban/${id}/breakdown`, { method: 'POST' });
    await onRefreshState();
  };

  const handleToggleSubtask = async (cardId: string, subId: string) => {
    await fetch(`/api/kanban/${cardId}/subtasks/${subId}/toggle`, { method: 'POST' });
    await onRefreshState();
  };

  const handleArchiveCard = async (card: KanbanCard) => {
    await fetch(`/api/kanban/${card.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ archived: !card.archived }),
    });
    await onRefreshState();
  };

  const handleDeleteCard = async (id: string) => {
    await fetch(`/api/kanban/${id}`, { method: 'DELETE' });
    await onRefreshState();
  };

  const handleAddIdea = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ideaTitle.trim()) return;
    await fetch('/api/ideas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: ideaTitle.trim(),
        description: ideaDesc.trim(),
        impact: ideaImpact,
        effort: ideaEffort,
      }),
    });
    setIdeaTitle('');
    setIdeaDesc('');
    await onRefreshState();
  };

  const handlePromoteIdea = async (id: string, withAiBreakdown: boolean) => {
    await fetch(`/api/ideas/${id}/promote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ withAiBreakdown }),
    });
    await onRefreshState();
    setRightTab('kanban');
  };

  const handleIdeaStatus = async (id: string, status: IdeaStatus) => {
    await fetch(`/api/ideas/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    await onRefreshState();
  };

  const handleAddIdeaComment = async (id: string) => {
    if (!ideaComment.trim()) return;
    await fetch(`/api/ideas/${id}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: ideaComment.trim() }),
    });
    setIdeaComment('');
    await onRefreshState();
  };

  const visibleKanban = kanban.filter((c) => (showArchived ? c.archived : !c.archived));
  const inProgressCount = kanban.filter((c) => !c.archived && c.status === 'in_progress').length;
  const agingHours = settings.kanbanAgingHours || 48;
  const selectedArtifact =
    artifacts.find((a) => a.id === selectedArtifactId) || artifacts[0] || null;

  const filteredIdeas = ideas.filter((i) => {
    if (ideaFilter === 'active') return i.status === 'new' || i.status === 'reviewed';
    return i.status === ideaFilter;
  });

  const renderKanbanCard = (card: KanbanCard) => {
    const ageHours = Math.floor((Date.now() - Date.parse(card.updatedAt)) / 3_600_000);
    const isAged = card.status !== 'done' && ageHours >= agingHours;
    const assigneeName =
      agents.find((a) => a.id === card.assignedAgentId)?.name || tx('Nincs felelős');
    const blockingCards = (card.blockedBy || [])
      .map((bid) => kanban.find((k) => k.id === bid))
      .filter((k): k is KanbanCard => Boolean(k && k.status !== 'done'));

    // prettier-ignore
    return (
      <SwarmChatViewPart1
        ctx={{ ageHours, assigneeName, blockingCards, card, isAged, handleAiBreakdown, handleArchiveCard, handleBindBranch, handleDeleteCard, handleMoveCard, handleToggleSubtask, handleToggleWorktree, t, tx, }}
      />
    );
  };

  // prettier-ignore
  return (
    <SwarmChatViewPart2
      ctx={{ abortRef, activeCard, activeLang, agents, artifacts, attachImageFile, attachments, audioInputRef, cardError, cardLoading, continuousVoice, copiedId, councilRunning, doctorMsg, expandedIdeaId, fileInputRef, filteredIdeas, handleAddCard, handleAddIdea, handleAddIdeaComment, handleAudioUpload, handleCopyMessage, handleCouncil, handleCreateTemplate, handleCreateThread, handleForkFromMessage, handleGenerateImage, handleIdeaStatus, handlePaste, handlePromoteIdea, handleRedTeam, handleRegenerateLast, handleRewind, handleRunKanbanWorker, handleSendStream, handleVoiceDictate, ideaComment, ideaDesc, ideaEffort, ideaFilter, ideaImpact, ideaTitle, ideas, imgBusy, inProgressCount, input, intlLocale, kanban, lanDevices, listening, mediaNotice, morningData, newCardBlockedBy, newCardDesc, newCardEstMins, newCardPriority, newCardSprint, newCardTitle, newThreadFolder, newThreadIsolation, newThreadTitle, onNavigate, onRefreshState, openActionCard, preset, previewOpenIds, promptTemplates, quotaData, redTeamBusyId, regenerating, renderKanbanCard, rightTab, selectedArtifact, selectedThreadId, sending, setActiveCard, setAttachments, setContinuousVoice, setDoctorMsg, setExpandedIdeaId, setIdeaComment, setIdeaDesc, setIdeaEffort, setIdeaFilter, setIdeaImpact, setIdeaTitle, setInput, setNewCardBlockedBy, setNewCardDesc, setNewCardEstMins, setNewCardPriority, setNewCardSprint, setNewCardTitle, setNewThreadFolder, setNewThreadIsolation, setNewThreadTitle, setPreset, setPreviewOpenIds, setRightTab, setSelectedArtifactId, setSelectedThreadId, setShowArchived, setShowTplDrawer, setSwimlane, setTargetAgentId, setTplBody, setTplCmd, setTplTitle, setViewMode, settings, showArchived, showTplDrawer, slashSuggestions, streamingText, swimlane, t, targetAgentId, threadMessages, threads, tplBody, tplCmd, tplTitle, tx, userAgents, viewMode, visibleKanban, workerMsg, workerRunning, }}
    />
  );
};
