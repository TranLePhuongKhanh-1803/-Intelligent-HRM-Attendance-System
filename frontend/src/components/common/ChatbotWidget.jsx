import React, { useState, useRef, useEffect } from 'react';
import {
  LuX,
  LuSend,
  LuBot,
  LuKey,
  LuRotateCcw,
  LuMinus,
  LuMaximize2,
  LuMinimize2,
  LuCopy,
  LuRefreshCw,
  LuPencil,
  LuThumbsUp,
  LuThumbsDown,
  LuCheck,
  LuMenu
} from 'react-icons/lu';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';

const QUICK_PROMPTS = [
  { label: 'Chấm công hôm nay', query: 'Hôm nay tôi đã chấm công chưa và tháng này tôi đi làm bao nhiêu buổi?' },
  { label: 'Chi tiết lương & thưởng', query: 'Cho tôi xem chi tiết bảng lương, phụ cấp, OT và tiền thưởng gần nhất của tôi trong CSDL?' },
  { label: 'Số ngày phép còn lại', query: 'Tôi đã dùng bao nhiêu ngày phép và còn lại bao nhiêu ngày phép năm?' },
  { label: 'Cổng OT & Hợp đồng', query: 'Cho tôi xem thông tin hợp đồng lao động và trạng thái mở cổng tăng ca OT của phòng tôi?' },
  { label: 'Cơ cấu phòng ban & Trưởng phòng', query: 'Cho tôi xem danh sách các phòng ban và Trưởng phòng hiện tại trong công ty?' },
];

export const ChatbotWidget = () => {
  const { user } = useAuth();
  const userName = user?.name || 'bạn';

  const buildWelcomeMessage = (name) => ({
    sender: 'ai',
    isWelcome: true,
    text: `Xin chào ${name}! Mình là trợ lý ảo HRM. Bạn cứ hỏi thẳng như nói chuyện: tra cứu giờ chấm công, số ngày phép còn lại, bảng lương, hợp đồng lao động, cổng tăng ca (OT) của chính bạn – mình tra giúp ngay từ CSDL, không cần vào từng mục. Bạn cũng có thể hỏi ngày giờ, cơ cấu phòng ban hoặc nhờ mình soạn đơn từ.`,
    timestamp: new Date(),
  });

  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [showQuickPrompts, setShowQuickPrompts] = useState(false);
  const [messages, setMessages] = useState([buildWelcomeMessage(userName)]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [hasGeminiKey, setHasGeminiKey] = useState(false);
  const [showKeyConfig, setShowKeyConfig] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [savingKey, setSavingKey] = useState(false);
  const [keyStatusMsg, setKeyStatusMsg] = useState('');
  const [copiedIdx, setCopiedIdx] = useState(null);
  const [feedbackMap, setFeedbackMap] = useState({});

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].isWelcome) {
        return [buildWelcomeMessage(userName)];
      }
      return prev;
    });
  }, [userName]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
      inputRef.current?.focus();
      api
        .get('/ai/status')
        .then((res) => setHasGeminiKey(Boolean(res.data?.hasApiKey)))
        .catch(() => {});
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [messages, isOpen]);

  const handleResetChat = () => {
    setMessages([buildWelcomeMessage(userName)]);
    setInput('');
    setFeedbackMap({});
  };

  const handleCopyText = (text, idx) => {
    const clean = String(text || '').replace(/\*\*/g, '');
    navigator.clipboard?.writeText(clean);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1500);
  };

  const handleSaveApiKey = async (e) => {
    e.preventDefault();
    if (!apiKeyInput.trim() || savingKey) return;
    try {
      setSavingKey(true);
      setKeyStatusMsg('');
      const res = await api.post('/ai/config', { apiKey: apiKeyInput.trim() });
      setHasGeminiKey(true);
      setApiKeyInput('');
      setShowKeyConfig(false);
      setMessages((prev) => [
        ...prev,
        {
          sender: 'ai',
          text: `Đã kết nối thành công khóa API với mô hình **gemini-3.1-flash-lite** và Cơ sở dữ liệu HRM! (${res.data?.message || 'Sẵn sàng phục vụ'})`,
          timestamp: new Date(),
        },
      ]);
    } catch (err) {
      setKeyStatusMsg(err.response?.data?.message || 'Không thể xác thực API Key.');
    } finally {
      setSavingKey(false);
    }
  };

  const handleSend = async (textToSend) => {
    const queryText = (textToSend || input).trim();
    if (!queryText || loading) return;

    const userMsg = {
      sender: 'user',
      text: queryText,
      timestamp: new Date(),
    };

    const recentHistory = messages.slice(-8).map((m) => ({ sender: m.sender, text: m.text }));
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setShowQuickPrompts(false);
    setLoading(true);

    try {
      const res = await api.post('/ai/chat', {
        message: queryText,
        history: recentHistory,
      });
      const aiReply = res.data?.reply || 'Hệ thống đã nhận thông tin.';
      if (res.data?.mode === 'gemini_rag') {
        setHasGeminiKey(true);
      }
      setMessages((prev) => [
        ...prev,
        {
          sender: 'ai',
          text: aiReply,
          timestamp: new Date(),
          queryOrigin: queryText,
        },
      ]);
    } catch (err) {
      const errMsg =
        err.response?.data?.message ||
        'Hệ thống Trợ lý ảo đang bận, vui lòng thử lại sau ít phút.';
      setMessages((prev) => [
        ...prev,
        {
          sender: 'ai',
          text: errMsg,
          timestamp: new Date(),
          isError: true,
          queryOrigin: queryText,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const renderFormattedText = (text) => {
    const parts = String(text || '').split('\n');
    return parts.map((line, lineIdx) => {
      if (!line.trim()) {
        return <div key={lineIdx} style={{ height: '6px' }} />;
      }
      const segments = line.split(/(\*\*.*?\*\*|`.*?`)/g);
      return (
        <p key={lineIdx} style={{ margin: lineIdx === 0 ? 0 : '5px 0 0', lineHeight: 1.58 }}>
          {segments.map((seg, sIdx) => {
            if (seg.startsWith('**') && seg.endsWith('**')) {
              return (
                <strong key={sIdx} style={{ fontWeight: 700, color: '#0f172a' }}>
                  {seg.slice(2, -2)}
                </strong>
              );
            }
            if (seg.startsWith('`') && seg.endsWith('`')) {
              return (
                <code
                  key={sIdx}
                  style={{
                    fontFamily: 'monospace',
                    fontSize: '0.82rem',
                    padding: '1px 6px',
                    borderRadius: '4px',
                    background: 'rgba(15, 23, 42, 0.08)',
                    color: '#0f172a',
                    fontWeight: 600,
                  }}
                >
                  {seg.slice(1, -1)}
                </code>
              );
            }
            return seg;
          })}
        </p>
      );
    });
  };

  return (
    <div
      className="chatbot-widget-container"
      style={{ position: 'fixed', bottom: '20px', right: '20px', zIndex: 1050 }}
    >
      {/* Nút mở Chatbot nổi */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="chatbot-trigger-btn"
          style={{
            width: '58px',
            height: '58px',
            borderRadius: '18px',
            background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
            color: '#38bdf8',
            border: '2px solid rgba(56, 189, 248, 0.35)',
            boxShadow: '0 10px 28px rgba(15, 23, 42, 0.45)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'transform 0.2s ease, box-shadow 0.2s ease',
            position: 'relative',
          }}
          aria-label="Mở Trợ lý ảo HRM"
          title="Trợ lý ảo HRM – gemini-3.1-flash-lite + CSDL"
        >
          <LuBot size={28} />
          <span
            style={{
              position: 'absolute',
              top: '-3px',
              right: '-3px',
              width: '14px',
              height: '14px',
              borderRadius: '50%',
              background: '#10b981',
              border: '2px solid #ffffff',
            }}
          />
        </button>
      )}

      {/* Khung cửa sổ Chatbot */}
      {isOpen && (
        <div
          className="chatbot-panel-enterprise"
          style={{
            width: isExpanded ? '680px' : '460px',
            maxWidth: 'calc(100vw - 24px)',
            height: isExpanded ? '720px' : '600px',
            maxHeight: 'calc(100vh - 48px)',
            background: '#ffffff',
            borderRadius: '14px',
            border: '1px solid #cbd5e1',
            boxShadow: '0 24px 54px rgba(15, 23, 42, 0.32)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            transition: 'width 0.22s ease, height 0.22s ease',
          }}
        >
          {/* Header chuẩn phong cách Dark Navy + Viền cam + Huy hiệu gemini-3.1-flash-lite */}
          <div
            className="chatbot-header-bar"
            style={{
              padding: '11px 14px',
              background: '#111c2d',
              color: '#ffffff',
              borderBottom: '2.5px solid #ea580c',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              flexShrink: 0,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
              <button
                type="button"
                onClick={() => setShowQuickPrompts((prev) => !prev)}
                title="Gợi ý câu hỏi tra cứu nhanh"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  padding: '4px',
                  display: 'flex',
                  alignItems: 'center',
                  flexShrink: 0,
                }}
              >
                <LuMenu size={18} />
              </button>

              {/* Icon Robot phát sáng */}
              <div
                className="chatbot-header-avatar"
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '10px',
                  background: 'radial-gradient(circle at 50% 40%, rgba(56, 189, 248, 0.28), rgba(15, 23, 42, 0.95))',
                  border: '1px solid rgba(56, 189, 248, 0.4)',
                  boxShadow: '0 0 12px rgba(56, 189, 248, 0.25)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#7dd3fc',
                  flexShrink: 0,
                }}
              >
                <LuBot size={22} />
              </div>

              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <h4
                    style={{
                      margin: 0,
                      fontSize: '14px',
                      fontWeight: 800,
                      color: '#ffffff',
                      letterSpacing: '-0.01em',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    Trợ lý ảo HRM
                  </h4>
                  <span
                    style={{
                      display: 'inline-block',
                      fontSize: '10.5px',
                      fontWeight: 700,
                      padding: '1px 8px',
                      borderRadius: '999px',
                      background: 'rgba(16, 185, 129, 0.18)',
                      color: '#34d399',
                      border: '1px solid rgba(16, 185, 129, 0.35)',
                      letterSpacing: '0.2px',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                    }}
                  >
                    gemini-3.1-flash-lite
                  </span>
                </div>
                <div
                  className="chatbot-header-subtitle"
                  style={{
                    fontSize: '11px',
                    color: '#94a3b8',
                    marginTop: '2px',
                    lineHeight: 1.3,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  Phân tích bằng AI, tra cứu CSDL chấm công, lương & đơn từ
                </div>
              </div>
            </div>

            {/* Cụm nút điều khiển góc phải Header: Mới, API Key, Thu nhỏ, Phóng to, Đóng */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '2px', flexShrink: 0 }}>
              <button
                type="button"
                onClick={handleResetChat}
                title="Làm mới cuộc trò chuyện"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#cbd5e1',
                  cursor: 'pointer',
                  padding: '5px 6px',
                  borderRadius: '6px',
                  fontSize: '11.5px',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  whiteSpace: 'nowrap',
                }}
              >
                <LuRotateCcw size={13} />
                <span className="chatbot-btn-text-mobile-hide">Mới</span>
              </button>

              <button
                type="button"
                onClick={() => setShowKeyConfig((prev) => !prev)}
                title="Cấu hình khóa Google Gemini API"
                style={{
                  background: showKeyConfig ? 'rgba(56, 189, 248, 0.2)' : 'transparent',
                  border: 'none',
                  color: hasGeminiKey ? '#34d399' : '#94a3b8',
                  cursor: 'pointer',
                  padding: '5px',
                  borderRadius: '6px',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <LuKey size={14} />
              </button>

              <button
                type="button"
                className="chatbot-desktop-only-btn"
                onClick={() => setIsOpen(false)}
                title="Thu nhỏ"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  padding: '5px',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <LuMinus size={15} />
              </button>

              <button
                type="button"
                className="chatbot-desktop-only-btn"
                onClick={() => setIsExpanded((prev) => !prev)}
                title={isExpanded ? 'Thu gọn khung chat' : 'Mở rộng khung chat'}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  padding: '5px',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                {isExpanded ? <LuMinimize2 size={14} /> : <LuMaximize2 size={14} />}
              </button>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Đóng"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  padding: '5px',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <LuX size={18} />
              </button>
            </div>
          </div>

          {/* Ngăn cấu hình nhanh Gemini API Key */}
          {showKeyConfig && (
            <form
              onSubmit={handleSaveApiKey}
              style={{
                padding: '10px 14px',
                background: '#f8fafc',
                borderBottom: '1px solid #e2e8f0',
                fontSize: '12px',
              }}
            >
              <div style={{ fontWeight: 700, color: '#0f172a', marginBottom: '4px' }}>
                Kết nối khóa Google Gemini API (Lưu trực tiếp vào CSDL):
              </div>
              <div style={{ display: 'flex', gap: '6px' }}>
                <input
                  type="password"
                  className="form-input"
                  placeholder="Dán GEMINI_API_KEY (AIzaSy...) vào đây..."
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  style={{ height: '32px', fontSize: '12px', flex: 1 }}
                />
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={savingKey || !apiKeyInput.trim()}
                  style={{ height: '32px', padding: '0 12px', fontSize: '12px' }}
                >
                  {savingKey ? 'Đang lưu...' : 'Lưu khóa'}
                </button>
              </div>
              {keyStatusMsg && (
                <div style={{ color: '#dc2626', marginTop: '4px', fontSize: '11px' }}>
                  {keyStatusMsg}
                </div>
              )}
            </form>
          )}

          {/* Ngăn câu hỏi gợi ý nhanh khi bấm nút Menu */}
          {showQuickPrompts && (
            <div
              style={{
                padding: '10px 14px',
                background: '#f8fafc',
                borderBottom: '1px solid #e2e8f0',
                display: 'flex',
                flexWrap: 'wrap',
                gap: '6px',
              }}
            >
              {QUICK_PROMPTS.map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSend(item.query)}
                  disabled={loading}
                  style={{
                    fontSize: '11.5px',
                    padding: '5px 10px',
                    borderRadius: '999px',
                    background: '#ffffff',
                    color: '#1e293b',
                    border: '1px solid #cbd5e1',
                    cursor: 'pointer',
                    fontWeight: 600,
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}

          {/* Danh sách tin nhắn */}
          <div
            style={{
              flex: 1,
              padding: '16px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              background: '#ffffff',
            }}
          >
            {messages.map((msg, index) => {
              const isUser = msg.sender === 'user';
              const isWelcome = Boolean(msg.isWelcome);

              if (isUser) {
                return (
                  <div
                    key={index}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-end',
                    }}
                  >
                    <div
                      style={{
                        maxWidth: '82%',
                        padding: '11px 16px',
                        borderRadius: '6px',
                        background: '#111c2d',
                        color: '#ffffff',
                        fontSize: '13.5px',
                        fontWeight: 700,
                        lineHeight: 1.5,
                        boxShadow: '0 2px 6px rgba(15, 23, 42, 0.12)',
                      }}
                    >
                      {msg.text}
                    </div>

                    {/* Thanh công cụ dưới câu hỏi của người dùng: Copy, Thử lại, Sửa */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        marginTop: '6px',
                        paddingRight: '4px',
                        color: '#64748b',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => handleCopyText(msg.text, `u-${index}`)}
                        title="Sao chép câu hỏi"
                        style={{
                          background: 'none',
                          border: 'none',
                          color: copiedIdx === `u-${index}` ? '#10b981' : '#64748b',
                          cursor: 'pointer',
                          padding: '2px',
                          display: 'flex',
                        }}
                      >
                        {copiedIdx === `u-${index}` ? <LuCheck size={14} /> : <LuCopy size={14} />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSend(msg.text)}
                        disabled={loading}
                        title="Gửi lại câu hỏi này"
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#64748b',
                          cursor: 'pointer',
                          padding: '2px',
                          display: 'flex',
                        }}
                      >
                        <LuRefreshCw size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setInput(msg.text);
                          inputRef.current?.focus();
                        }}
                        title="Chỉnh sửa câu hỏi"
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#64748b',
                          cursor: 'pointer',
                          padding: '2px',
                          display: 'flex',
                        }}
                      >
                        <LuPencil size={14} />
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={index}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                  }}
                >
                  <div
                    style={{
                      width: '94%',
                      padding: '13px 16px',
                      borderRadius: '4px',
                      background: isWelcome ? '#fffaf3' : '#fdfBF7',
                      color: '#1e293b',
                      border: '1px solid #e2e8f0',
                      borderLeft: isWelcome
                        ? '3.5px solid #ea580c'
                        : msg.isError
                        ? '3.5px solid #dc2626'
                        : '3.5px solid #111c2d',
                      fontSize: '13.5px',
                      lineHeight: 1.58,
                    }}
                  >
                    {renderFormattedText(msg.text)}
                  </div>

                  {/* Thanh công cụ dưới câu trả lời của AI: Copy, Tạo lại, Thích, Không thích */}
                  {!isWelcome && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '12px',
                        marginTop: '6px',
                        paddingLeft: '4px',
                        color: '#64748b',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => handleCopyText(msg.text, `a-${index}`)}
                        title="Sao chép câu trả lời"
                        style={{
                          background: 'none',
                          border: 'none',
                          color: copiedIdx === `a-${index}` ? '#10b981' : '#64748b',
                          cursor: 'pointer',
                          padding: '2px',
                          display: 'flex',
                        }}
                      >
                        {copiedIdx === `a-${index}` ? <LuCheck size={14} /> : <LuCopy size={14} />}
                      </button>
                      {msg.queryOrigin && (
                        <button
                          type="button"
                          onClick={() => handleSend(msg.queryOrigin)}
                          disabled={loading}
                          title="Tạo lại câu trả lời"
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#64748b',
                            cursor: 'pointer',
                            padding: '2px',
                            display: 'flex',
                          }}
                        >
                          <LuRefreshCw size={14} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setFeedbackMap((prev) => ({ ...prev, [index]: 'up' }))
                        }
                        title="Câu trả lời hữu ích"
                        style={{
                          background: 'none',
                          border: 'none',
                          color: feedbackMap[index] === 'up' ? '#10b981' : '#64748b',
                          cursor: 'pointer',
                          padding: '2px',
                          display: 'flex',
                        }}
                      >
                        <LuThumbsUp size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setFeedbackMap((prev) => ({ ...prev, [index]: 'down' }))
                        }
                        title="Câu trả lời chưa sát"
                        style={{
                          background: 'none',
                          border: 'none',
                          color: feedbackMap[index] === 'down' ? '#ef4444' : '#64748b',
                          cursor: 'pointer',
                          padding: '2px',
                          display: 'flex',
                        }}
                      >
                        <LuThumbsDown size={14} />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            {loading && (
              <div
                style={{
                  width: '75%',
                  padding: '12px 16px',
                  borderRadius: '4px',
                  background: '#fdfbf7',
                  border: '1px solid #e2e8f0',
                  borderLeft: '3.5px solid #111c2d',
                  fontSize: '13px',
                  color: '#475569',
                }}
              >
                Đang truy vấn CSDL & phân tích câu trả lời...
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Thanh gợi ý nhanh phía trên ô nhập khi mới mở */}
          {messages.length <= 2 && !showQuickPrompts && (
            <div
              style={{
                padding: '8px 14px',
                background: '#f8fafc',
                borderTop: '1px solid #e2e8f0',
                display: 'flex',
                gap: '6px',
                overflowX: 'auto',
                whiteSpace: 'nowrap',
              }}
            >
              {QUICK_PROMPTS.map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSend(item.query)}
                  disabled={loading}
                  style={{
                    fontSize: '11.5px',
                    padding: '4px 10px',
                    borderRadius: '999px',
                    background: '#ffffff',
                    color: '#1e293b',
                    border: '1px solid #cbd5e1',
                    cursor: 'pointer',
                    fontWeight: 600,
                    flexShrink: 0,
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}

          {/* Ô nhập tin nhắn */}
          <div
            style={{
              padding: '12px 14px',
              background: '#f8fafc',
              borderTop: '1px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <input
              ref={inputRef}
              type="text"
              placeholder="Nhập câu hỏi (VD: hôm nay là ngày mấy, lương của tôi, phép còn lại...)"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={loading}
              style={{
                flex: 1,
                height: '40px',
                padding: '0 14px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#0f172a',
                fontSize: '13.5px',
                outline: 'none',
              }}
            />
            <button
              type="button"
              onClick={() => handleSend()}
              disabled={!input.trim() || loading}
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '8px',
                background: !input.trim() || loading ? '#cbd5e1' : '#111c2d',
                color: '#ffffff',
                border: 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: !input.trim() || loading ? 'not-allowed' : 'pointer',
                flexShrink: 0,
              }}
              aria-label="Gửi tin nhắn"
            >
              <LuSend size={17} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ChatbotWidget;

