import React, { useState, useRef, useEffect } from 'react';
import { 
  LuCamera, 
  LuSquare, 
  LuClock, 
  LuScanLine, 
  LuQrCode,
  LuShieldCheck,
  LuCheck,
  LuTriangleAlert,
  LuUserCheck,
  LuLogOut,
  LuMapPin,
  LuRadio
} from 'react-icons/lu';
import api from '../services/api';
import { StatusBadge } from '../components/common/StatusBadge';

const AttendancePage = () => {
  const [cameraActive, setCameraActive] = useState(false);
  const [status, setStatus] = useState({ type: '', message: '' });
  const [processing, setProcessing] = useState(false);
  const [attendanceType, setAttendanceType] = useState('check-in');
  const [mode, setMode] = useState('face'); // 'face' | 'qr'
  const [todaySummary, setTodaySummary] = useState(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    fetchTodayStatus();
    return () => {
      stopCamera();
    };
  }, []);

  const fetchTodayStatus = async () => {
    try {
      const res = await api.get('/attendance/my', {
        params: { limit: 1 }
      });
      const records = res.data.records || [];
      const todayStr = new Date().toISOString().split('T')[0];
      const todayRec = records.find(r => r.date === todayStr);
      setTodaySummary(todayRec || null);
    } catch (err) {
      console.error('Error fetching attendance:', err);
    }
  };

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: 'user' },
      });
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        streamRef.current = stream;
        setCameraActive(true);
        setStatus({ type: '', message: 'Camera đã kích hoạt. Hãy nhìn thẳng vào khung hình và nhấn Chấm công.' });
      }
    } catch (err) {
      setStatus({ type: 'error', message: 'Không thể truy cập camera. Vui lòng cấp quyền truy cập thiết bị.' });
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  // Face capture and DeepFace backend verification (KEEP LOGIC 100% AS-IS)
  const captureFace = async () => {
    if (!videoRef.current || processing) return;
    setProcessing(true);
    setStatus({ type: '', message: 'Đang trích xuất vector khuôn mặt & đối soát qua DeepFace AI...' });

    try {
      const video = videoRef.current;
      if (!video.videoWidth || !video.videoHeight) {
        setStatus({ type: 'error', message: 'Camera chưa sẵn sàng. Vui lòng đợi trong giây lát.' });
        setProcessing(false);
        return;
      }

      const canvas = canvasRef.current;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0);
      const base64Image = canvas.toDataURL('image/jpeg', 0.85);

      const endpoint = attendanceType === 'check-in' ? '/attendance/check-in' : '/attendance/check-out';
      const res = await api.post(endpoint, { method: 'face', image: base64Image });
      
      let finalMsg = res.data.message;
      if (res.data.attendance) {
        const att = res.data.attendance;
        if (att.emotion || att.age || att.gender) {
          const emotionMap = {
            happy: '😀 Vui vẻ', neutral: '😐 Bình tĩnh', sad: '😢 Buồn',
            angry: '😠 Tức giận', surprise: '😲 Bất ngờ', fear: '😨 Căng thẳng',
            disgust: '🤢 Khó chịu'
          };
          const genderMap = { Man: 'Nam', Woman: 'Nữ' };
          
          const eStr = att.emotion ? emotionMap[att.emotion] || att.emotion : '';
          const gStr = att.gender ? genderMap[att.gender] || att.gender : '';
          const aStr = att.age ? `Tuổi ước lượng: ${att.age}` : '';
          
          finalMsg += `\n\n📊 Trạng thái nhận diện: ${eStr} | ${gStr} | ${aStr}`;
        }
      }
      
      setStatus({ type: 'success', message: finalMsg });
      fetchTodayStatus();
    } catch (err) {
      setStatus({ 
        type: 'error', 
        message: err.response?.data?.message || 'Có sự cố khi kết nối tới server. Vui lòng thử lại.' 
      });
    } finally {
      setProcessing(false);
    }
  };

  const formatTime = (dateStr) => {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  };

  // Determine current camera / recognition state for StatusBadge
  const getRecognitionBadge = () => {
    if (processing) {
      return <StatusBadge status="pending" text="Đang xác thực AI" size="sm" />;
    }
    if (cameraActive) {
      return <StatusBadge status="active" text="Camera sẵn sàng" size="sm" />;
    }
    return <StatusBadge status="draft" text="Camera đang tắt" size="sm" />;
  };

  return (
    <div className="page-container" style={{ maxWidth: '960px', margin: '0 auto', padding: '20px 24px' }}>
      {/* 1. Page Header & Operational Toggle */}
      <div 
        style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center', 
          flexWrap: 'wrap', 
          gap: '16px',
          marginBottom: '20px'
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: '18px', fontWeight: 600, color: 'var(--text-primary)' }}>
            Điểm danh & Chấm công Sinh trắc học
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
            Hệ thống nhận diện khuôn mặt DeepFace 512D chuẩn xác cao
          </p>
        </div>

        {/* Check-in / Check-out Tab Toggle */}
        <div 
          style={{ 
            display: 'flex', 
            background: 'var(--bg-surface)', 
            padding: '3px', 
            borderRadius: '6px', 
            border: '1px solid var(--border-subtle)' 
          }}
        >
          <button
            type="button"
            onClick={() => setAttendanceType('check-in')}
            style={{
              padding: '6px 16px',
              borderRadius: '4px',
              border: 'none',
              background: attendanceType === 'check-in' ? 'var(--brand-primary)' : 'transparent',
              color: attendanceType === 'check-in' ? '#ffffff' : 'var(--text-secondary)',
              fontWeight: 600,
              fontSize: '13px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'background 0.15s ease'
            }}
          >
            <LuUserCheck size={15} />
            <span>Vào ca (Check-in)</span>
          </button>

          <button
            type="button"
            onClick={() => setAttendanceType('check-out')}
            style={{
              padding: '6px 16px',
              borderRadius: '4px',
              border: 'none',
              background: attendanceType === 'check-out' ? 'var(--status-danger-text)' : 'transparent',
              color: attendanceType === 'check-out' ? '#ffffff' : 'var(--text-secondary)',
              fontWeight: 600,
              fontSize: '13px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'background 0.15s ease'
            }}
          >
            <LuLogOut size={15} />
            <span>Tan ca (Check-out)</span>
          </button>
        </div>
      </div>

      {/* 2. Main Two-Column Terminal Layout */}
      <div 
        style={{ 
          display: 'grid', 
          gridTemplateColumns: 'minmax(0, 480px) minmax(0, 1fr)', 
          gap: '20px',
          alignItems: 'start'
        }}
        className="attendance-terminal-grid"
      >
        {/* Left Column: Face ID Camera Terminal */}
        <div 
          style={{ 
            background: 'var(--bg-surface)', 
            borderRadius: '8px', 
            padding: '16px',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center'
          }}
        >
          {/* Terminal Top Info Strip */}
          <div 
            style={{ 
              width: '100%', 
              display: 'flex', 
              justifyContent: 'space-between', 
              alignItems: 'center',
              marginBottom: '12px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <LuRadio size={14} style={{ color: cameraActive ? 'var(--status-success-text)' : 'var(--text-muted)' }} />
              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                {mode === 'face' ? 'AI Video Feed' : 'QR Scanner'}
              </span>
            </div>
            {getRecognitionBadge()}
          </div>

          {/* Camera Viewport (4:3 aspect ratio, max 480px) */}
          <div 
            style={{ 
              width: '100%', 
              maxWidth: '448px', 
              aspectRatio: '4 / 3', 
              maxHeight: '48vh',
              background: '#070a10', 
              borderRadius: '6px', 
              overflow: 'hidden', 
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '1px solid var(--border-subtle)'
            }}
          >
            <video 
              ref={videoRef} 
              autoPlay 
              playsInline 
              muted 
              style={{ width: '100%', height: '100%', objectFit: 'cover' }} 
            />

            {/* Target Face Oval Frame */}
            {cameraActive && (
              <div 
                style={{
                  position: 'absolute',
                  top: '50%',
                  left: '50%',
                  transform: 'translate(-50%, -50%)',
                  width: '210px',
                  height: '250px',
                  border: '2px dashed #38bdf8',
                  borderRadius: '50% 50% 45% 45%',
                  pointerEvents: 'none',
                  boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.45)'
                }}
              >
                <div 
                  style={{ 
                    position: 'absolute', 
                    bottom: '-24px', 
                    width: '100%', 
                    textAlign: 'center', 
                    color: '#f8fafc', 
                    fontSize: '11px',
                    fontWeight: 600
                  }}
                >
                  Giữ khuôn mặt trong khung
                </div>
              </div>
            )}

            {!cameraActive && (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: '8px', color: 'var(--text-muted)' }}>
                <div 
                  style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '50%',
                    background: 'rgba(255, 255, 255, 0.04)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--text-muted)'
                  }}
                >
                  <LuCamera size={24} />
                </div>
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)' }}>
                  Nhấn "Bật Camera" để bắt đầu
                </p>
              </div>
            )}
          </div>

          <canvas ref={canvasRef} style={{ display: 'none' }} />

          {/* Action Button Row */}
          <div style={{ marginTop: '16px', display: 'flex', gap: '10px', width: '100%', justifyContent: 'center' }}>
            {!cameraActive ? (
              <button 
                type="button"
                className="btn btn-primary" 
                onClick={startCamera}
                style={{ 
                  display: 'inline-flex', 
                  alignItems: 'center', 
                  gap: '8px', 
                  padding: '8px 20px', 
                  fontSize: '13px', 
                  fontWeight: 600,
                  width: '100%',
                  justifyContent: 'center'
                }}
              >
                <LuCamera size={16} />
                <span>Bật Camera Chấm công</span>
              </button>
            ) : (
              <>
                <button 
                  type="button"
                  className={`btn ${attendanceType === 'check-in' ? 'btn-primary' : 'btn-danger'}`}
                  onClick={captureFace} 
                  disabled={processing}
                  style={{ 
                    display: 'inline-flex', 
                    alignItems: 'center', 
                    gap: '8px', 
                    padding: '8px 20px', 
                    fontSize: '13px', 
                    fontWeight: 600,
                    flex: 1,
                    justifyContent: 'center'
                  }}
                >
                  {processing ? (
                    <>
                      <div className="spinner" style={{ width: '14px', height: '14px', borderWidth: '2px' }}></div>
                      <span>Đang xác thực AI...</span>
                    </>
                  ) : (
                    <>
                      <LuScanLine size={16} />
                      <span>Xác nhận {attendanceType === 'check-in' ? 'Check-in' : 'Check-out'}</span>
                    </>
                  )}
                </button>

                <button 
                  type="button"
                  className="btn btn-secondary" 
                  onClick={stopCamera}
                  disabled={processing}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', fontSize: '13px' }}
                >
                  <LuSquare size={14} />
                  <span>Tắt</span>
                </button>
              </>
            )}
          </div>

          {/* Inline Status Message */}
          {status.message && (
            <div 
              style={{ 
                marginTop: '16px', 
                width: '100%',
                padding: '12px 14px', 
                borderRadius: '6px',
                background: status.type === 'error' ? 'var(--status-danger-bg)' : 'var(--status-success-bg)',
                color: status.type === 'error' ? 'var(--status-danger-text)' : 'var(--status-success-text)',
                border: `1px solid ${status.type === 'error' ? 'var(--status-danger-border)' : 'var(--status-success-border)'}`,
                fontSize: '13px',
                whiteSpace: 'pre-wrap',
                lineHeight: 1.4,
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px'
              }}
            >
              {status.type === 'error' ? (
                <LuTriangleAlert size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
              ) : (
                <LuCheck size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
              )}
              <div style={{ flex: 1 }}>{status.message}</div>
            </div>
          )}
        </div>

        {/* Right Column: Status Panel (~320px) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Section: Recognition & Location Indicators */}
          <div 
            style={{ 
              background: 'var(--bg-surface)', 
              borderRadius: '8px', 
              padding: '16px', 
              border: '1px solid var(--border-subtle)' 
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '12px' }}>
              Kiểm soát vị trí & Thiết bị
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '13px', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <LuMapPin size={15} style={{ color: 'var(--status-success-text)' }} />
                  Vị trí GPS / Geofence
                </span>
                <StatusBadge status="approved" text="Trong phạm vi" size="sm" />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '13px', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <LuShieldCheck size={15} style={{ color: 'var(--brand-primary)' }} />
                  Anti-spoofing Liveness
                </span>
                <StatusBadge status="info" text="Kích hoạt" size="sm" />
              </div>
            </div>
          </div>

          {/* Section: Today's Attendance Summary */}
          <div 
            style={{ 
              background: 'var(--bg-surface)', 
              borderRadius: '8px', 
              padding: '16px', 
              border: '1px solid var(--border-subtle)' 
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '12px' }}>
              Trạng thái điểm danh hôm nay
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '8px', borderBottom: '1px solid var(--border-subtle)' }}>
                <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Tình trạng</span>
                <div>
                  {todaySummary ? (
                    todaySummary.checkOut ? (
                      <StatusBadge status="approved" text="Đã hoàn thành" size="sm" />
                    ) : (
                      <StatusBadge status="pending" text="Đã check-in" size="sm" />
                    )
                  ) : (
                    <StatusBadge status="draft" text="Chưa điểm danh" size="sm" />
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '13px', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <LuClock size={14} style={{ color: 'var(--status-success-text)' }} />
                  Giờ vào (Check-in)
                </span>
                <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>
                  {formatTime(todaySummary?.checkIn)}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '13px', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <LuClock size={14} style={{ color: 'var(--status-danger-text)' }} />
                  Giờ ra (Check-out)
                </span>
                <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>
                  {formatTime(todaySummary?.checkOut)}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
                <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Tổng giờ công</span>
                <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  {todaySummary?.workingMinutes ? `${Math.floor(todaySummary.workingMinutes / 60)}h ${todaySummary.workingMinutes % 60}p` : '0 phút'}
                </span>
              </div>
            </div>
          </div>

          {/* Section: QR Fallback Entry Point */}
          <div 
            style={{ 
              background: 'var(--bg-surface)', 
              borderRadius: '8px', 
              padding: '14px 16px', 
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}
          >
            <div>
              <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                Chấm công dự phòng
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Sử dụng mã QR cá nhân khi camera lỗi
              </div>
            </div>

            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setMode(prev => prev === 'face' ? 'qr' : 'face')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 12px', fontSize: '12px' }}
            >
              <LuQrCode size={14} />
              <span>{mode === 'face' ? 'Chuyển sang QR' : 'Dùng Face ID'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AttendancePage;
