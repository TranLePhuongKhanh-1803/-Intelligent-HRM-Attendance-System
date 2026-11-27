import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getRoleDashboardPath } from '../App';
import { 
  LuMail, 
  LuLock, 
  LuEye, 
  LuEyeOff, 
  LuBuilding2, 
  LuKeyRound, 
  LuArrowLeft, 
  LuCheck, 
  LuTriangleAlert, 
  LuRotateCcw,
  LuShieldCheck,
  LuScanFace,
  LuFileCheck2,
  LuCalculator,
  LuBot,
  LuUserCheck,
  LuUsers,
  LuBriefcase,
  LuUser
} from 'react-icons/lu';
import { Modal } from '../components/common/Modal';
import api from '../services/api';

const LoginPage = () => {
  const [email, setEmail] = useState('admin@hrm.com');
  const [password, setPassword] = useState('admin123');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  // Forgot Password Modal States (UC-03)
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotStep, setForgotStep] = useState(1); // 1: Email, 2: OTP & New Password
  const [forgotEmail, setForgotEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [forgotSuccess, setForgotSuccess] = useState('');
  const [resendTimer, setResendTimer] = useState(0);

  // Timer countdown for OTP resend (60 seconds)
  useEffect(() => {
    let interval = null;
    if (resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [resendTimer]);

  const handleQuickFill = (roleEmail, rolePass) => {
    setEmail(roleEmail);
    setPassword(rolePass);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    
    try {
      const user = await login(email, password);
      navigate(getRoleDashboardPath(user));
    } catch (err) {
      setError(err.response?.data?.message || 'Đăng nhập thất bại. Vui lòng kiểm tra lại email và mật khẩu.');
    } finally {
      setLoading(false);
    }
  };

  const openForgotModal = () => {
    setForgotEmail(email || '');
    setForgotStep(1);
    setOtp('');
    setNewPassword('');
    setConfirmPassword('');
    setForgotError('');
    setForgotSuccess('');
    setShowForgotModal(true);
  };

  // Step 1: Send OTP
  const handleSendOTP = async (e) => {
    e.preventDefault();
    if (!forgotEmail) {
      setForgotError('Vui lòng nhập địa chỉ Email.');
      return;
    }
    setForgotError('');
    setForgotSuccess('');
    setForgotLoading(true);

    try {
      const res = await api.post('/auth/forgot-password', { email: forgotEmail });
      setForgotSuccess(res.data?.message || 'Mã OTP đã được gửi đến email của bạn.');
      setOtp('');
      setNewPassword('');
      setConfirmPassword('');
      setForgotStep(2);
      setResendTimer(60);
    } catch (err) {
      setForgotError(err.response?.data?.message || 'Không thể gửi mã OTP. Vui lòng thử lại.');
    } finally {
      setForgotLoading(false);
    }
  };

  // Step 2: Reset Password with OTP
  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!otp || !newPassword) {
      setForgotError('Vui lòng nhập đầy đủ mã OTP và mật khẩu mới.');
      return;
    }
    if (newPassword.length < 6) {
      setForgotError('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setForgotError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setForgotError('');
    setForgotLoading(true);

    try {
      const res = await api.post('/auth/reset-password', {
        email: forgotEmail,
        otp,
        newPassword
      });
      setForgotSuccess(res.data?.message || 'Đổi mật khẩu thành công!');
      setTimeout(() => {
        setShowForgotModal(false);
        setPassword(newPassword);
        setEmail(forgotEmail);
      }, 1500);
    } catch (err) {
      setForgotError(err.response?.data?.message || 'Mã OTP không chính xác hoặc đã hết hạn.');
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-split-shell">
        {/* Cột trái: Giới thiệu hệ thống & 4 trụ cột công nghệ */}
        <div className="login-showcase-panel">
          <div>
            <div className="login-showcase-badge">
              <LuShieldCheck size={15} />
              <span>HỆ THỐNG QUẢN TRỊ NHÂN SỰ & CHẤM CÔNG THÔNG MINH</span>
            </div>

            <h2 className="login-showcase-title">
              Nền tảng Số hóa Nhân sự, Chấm công Khuôn mặt & Tính lương Tự động
            </h2>
            <p className="login-showcase-desc">
              Hệ thống quản lý khép kín toàn bộ vòng đời nhân sự trong doanh nghiệp: từ tuyển dụng, hợp đồng pháp lý, chấm công sinh trắc học chống giả mạo đến bảng lương và trợ lý ảo thông minh.
            </p>

            <div className="login-feature-grid">
              <div className="login-feature-item">
                <div className="login-feature-icon">
                  <LuScanFace size={20} />
                </div>
                <div>
                  <h3>Chấm công Khuôn mặt 512D & Định vị GPS</h3>
                  <p>Trích xuất đặc trưng khuôn mặt ArcFace kết hợp kiểm tra chống giả mạo qua màn hình và bán kính văn phòng.</p>
                </div>
              </div>

              <div className="login-feature-item">
                <div className="login-feature-icon">
                  <LuFileCheck2 size={20} />
                </div>
                <div>
                  <h3>Hợp đồng Lao động, Nghỉ phép & Tăng ca</h3>
                  <p>Quản lý hợp đồng 6 danh mục, xuất bản in PDF, kiểm soát cổng đăng ký tăng ca theo phòng ban và giải trình công.</p>
                </div>
              </div>

              <div className="login-feature-item">
                <div className="login-feature-icon">
                  <LuCalculator size={20} />
                </div>
                <div>
                  <h3>Tính lương Tự động & Phân quyền Chặt chẽ</h3>
                  <p>Tự động đồng bộ ngày công, phụ cấp, khen thưởng, bảo hiểm (10.5%) và tách biệt luồng Kế toán khóa sổ - Quản trị phê duyệt.</p>
                </div>
              </div>

              <div className="login-feature-item">
                <div className="login-feature-icon">
                  <LuBot size={20} />
                </div>
                <div>
                  <h3>Trợ lý Ảo AI Kết nối Cơ sở dữ liệu</h3>
                  <p>Tích hợp trí tuệ nhân tạo truy vấn trực tiếp dữ liệu chấm công, số ngày phép còn lại và phiếu lương cá nhân theo thời gian thực.</p>
                </div>
              </div>
            </div>
          </div>

          <div className="login-showcase-footer">
            <div className="login-status-pill">
              <span className="login-status-dot" />
              <span>Hệ thống trực tuyến ổn định</span>
            </div>
            <div className="login-showcase-meta">
              Mã hóa dữ liệu sinh trắc học • Phân quyền 5 cấp độ
            </div>
          </div>
        </div>

        {/* Cột phải: Biểu mẫu đăng nhập */}
        <div className="login-form-panel">
          <div className="login-logo" style={{ textAlign: 'center', marginBottom: '20px' }}>
            <div className="sidebar-logo-icon" style={{ margin: '0 auto 10px auto', width: '48px', height: '48px', borderRadius: '12px' }}>
              <LuBuilding2 size={26} />
            </div>
            <h1 style={{ fontSize: '1.45rem', fontWeight: 800, margin: 0 }}>HRM Enterprise</h1>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', margin: '4px 0 0' }}>
              Đăng nhập vào không gian làm việc doanh nghiệp
            </p>
          </div>

          {/* Quick Role Fill Toolbar */}
          <div className="login-quick-roles">
            <div className="login-quick-roles-title">
              Chọn nhanh tài khoản dùng thử theo vai trò:
            </div>
            <div className="login-quick-roles-grid">
              <button
                type="button"
                className={`login-role-chip ${email === 'admin@hrm.com' ? 'active' : ''}`}
                onClick={() => handleQuickFill('admin@hrm.com', 'admin123')}
              >
                <LuShieldCheck size={13} />
                <span>Quản trị viên</span>
              </button>
              <button
                type="button"
                className={`login-role-chip ${email === 'user@hrm.com' ? 'active' : ''}`}
                onClick={() => handleQuickFill('user@hrm.com', 'user123')}
              >
                <LuBriefcase size={13} />
                <span>Trưởng phòng (IT)</span>
              </button>
              <button
                type="button"
                className={`login-role-chip ${email === 'user1@hrm.com' ? 'active' : ''}`}
                onClick={() => handleQuickFill('user1@hrm.com', 'user123')}
              >
                <LuUser size={13} />
                <span>Nhân viên</span>
              </button>
            </div>
          </div>

          {error && (
            <div
              className="login-error"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 14px',
                borderRadius: '8px',
                background: 'var(--status-rejected-bg)',
                color: 'var(--status-rejected-text)',
                border: '1px solid var(--status-rejected-border)',
                fontSize: '0.84rem',
                marginBottom: '16px'
              }}
            >
              <LuTriangleAlert size={18} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="form-group" style={{ marginBottom: '15px' }}>
              <label className="form-label" style={{ fontWeight: 600, fontSize: '0.8125rem', marginBottom: '6px', display: 'block' }}>
                Thư điện tử công ty
              </label>
              <div style={{ position: 'relative' }}>
                <LuMail style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} size={18} />
                <input
                  id="login-email"
                  type="email"
                  className="form-input"
                  style={{ paddingLeft: '38px', height: '42px', fontSize: '0.9rem' }}
                  placeholder="admin@hrm.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: '10px' }}>
              <label className="form-label" style={{ fontWeight: 600, fontSize: '0.8125rem', marginBottom: '6px', display: 'block' }}>
                Mật khẩu bảo mật
              </label>
              <div style={{ position: 'relative' }}>
                <LuLock style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} size={18} />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  className="form-input"
                  style={{ paddingLeft: '38px', paddingRight: '38px', height: '42px', fontSize: '0.9rem' }}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  style={{
                    position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 4,
                    display: 'flex', alignItems: 'center'
                  }}
                >
                  {showPassword ? <LuEyeOff size={18} /> : <LuEye size={18} />}
                </button>
              </div>
            </div>

            {/* Forgot Password Link (UC-03) */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
              <span style={{ fontSize: '0.77rem', color: 'var(--text-muted)' }}>
                 Phiên đăng nhập bảo mật SSL
              </span>
              <button
                type="button"
                onClick={openForgotModal}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--accent-primary)',
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  padding: '2px 0'
                }}
              >
                Quên mật khẩu?
              </button>
            </div>

            <button
              id="login-submit"
              type="submit"
              className="btn btn-primary login-btn"
              style={{ width: '100%', height: '42px', fontSize: '0.9375rem', fontWeight: 600 }}
              disabled={loading}
            >
              {loading ? 'Đang xác thực...' : 'Đăng nhập hệ thống'}
            </button>

            <button
              type="button"
              className="btn btn-secondary login-btn"
              style={{ width: '100%', marginTop: '10px', height: '40px', fontSize: '0.875rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
              onClick={() => navigate('/')}
            >
              <LuArrowLeft size={16} />
              <span>Quay lại trang chủ</span>
            </button>
          </form>

          <p style={{ textAlign: 'center', marginTop: 20, marginBottom: 0, fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Hệ thống Quản trị Nhân sự & Chấm công Thông minh • HRM Enterprise
          </p>
        </div>
      </div>

      {/* Forgot Password Modal (UC-03) */}
      <Modal
        isOpen={showForgotModal}
        onClose={() => !forgotLoading && setShowForgotModal(false)}
        title={forgotStep === 1 ? 'Khôi phục mật khẩu' : 'Xác thực OTP & Đổi mật khẩu'}
        subtitle={forgotStep === 1 ? 'Nhập email tài khoản để nhận mã OTP xác thực' : `Mã OTP đã được gửi đến ${forgotEmail}`}
        icon={LuKeyRound}
        maxWidth="460px"
      >
        {forgotError && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: '8px',
              background: 'var(--status-rejected-bg)',
              color: 'var(--status-rejected-text)',
              border: '1px solid var(--status-rejected-border)',
              fontSize: '0.85rem',
              marginBottom: '16px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <LuTriangleAlert size={18} style={{ flexShrink: 0 }} />
            <span>{forgotError}</span>
          </div>
        )}

        {forgotSuccess && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: '8px',
              background: 'var(--status-approved-bg)',
              color: 'var(--status-approved-text)',
              border: '1px solid var(--status-approved-border)',
              fontSize: '0.85rem',
              marginBottom: '16px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <LuCheck size={18} style={{ flexShrink: 0 }} />
            <span>{forgotSuccess}</span>
          </div>
        )}

        {forgotStep === 1 ? (
          <form onSubmit={handleSendOTP}>
            <div className="form-group" style={{ marginBottom: '20px' }}>
              <label className="form-label" style={{ fontWeight: 600, fontSize: '0.8125rem', marginBottom: '6px', display: 'block' }}>
                Email tài khoản cần đặt lại mật khẩu
              </label>
              <div style={{ position: 'relative' }}>
                <LuMail style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} size={18} />
                <input
                  type="email"
                  className="form-input"
                  style={{ paddingLeft: '38px', height: '42px', fontSize: '0.9rem' }}
                  placeholder="name@hrm.com"
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowForgotModal(false)}
                disabled={forgotLoading}
              >
                Hủy bỏ
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={forgotLoading}
              >
                {forgotLoading ? 'Đang gửi OTP...' : 'Gửi mã OTP'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleResetPassword} autoComplete="off">
            <div className="form-group" style={{ marginBottom: '16px' }}>
              <label className="form-label" style={{ fontWeight: 600, fontSize: '0.8125rem', marginBottom: '6px', display: 'block' }}>
                Mã xác thực OTP (6 chữ số)
              </label>
              <input
                type="text"
                name="otp_code_6digits"
                inputMode="numeric"
                pattern="[0-9]{6}"
                autoComplete="off"
                data-lpignore="true"
                data-form-type="other"
                className="form-input"
                style={{
                  height: '44px',
                  fontSize: '1.25rem',
                  letterSpacing: '0.3em',
                  textAlign: 'center',
                  fontWeight: 700
                }}
                maxLength={6}
                placeholder="Nhập 6 chữ số OTP"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                required
              />
            </div>

            <div className="form-group" style={{ marginBottom: '16px' }}>
              <label className="form-label" style={{ fontWeight: 600, fontSize: '0.8125rem', marginBottom: '6px', display: 'block' }}>
                Mật khẩu mới
              </label>
              <div style={{ position: 'relative' }}>
                <LuLock style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} size={18} />
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  name="new_reset_password"
                  autoComplete="new-password"
                  className="form-input"
                  style={{ paddingLeft: '38px', paddingRight: '38px', height: '42px', fontSize: '0.9rem' }}
                  placeholder="Tối thiểu 6 ký tự"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword(!showNewPassword)}
                  style={{
                    position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 4
                  }}
                >
                  {showNewPassword ? <LuEyeOff size={18} /> : <LuEye size={18} />}
                </button>
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: '20px' }}>
              <label className="form-label" style={{ fontWeight: 600, fontSize: '0.8125rem', marginBottom: '6px', display: 'block' }}>
                Nhập lại mật khẩu mới
              </label>
              <div style={{ position: 'relative' }}>
                <LuShieldCheck style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} size={18} />
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  name="confirm_reset_password"
                  autoComplete="new-password"
                  className="form-input"
                  style={{ paddingLeft: '38px', height: '42px', fontSize: '0.9rem' }}
                  placeholder="Xác nhận mật khẩu"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '20px' }}>
              <button
                type="button"
                onClick={handleSendOTP}
                disabled={resendTimer > 0 || forgotLoading}
                style={{
                  background: 'none',
                  border: 'none',
                  color: resendTimer > 0 ? 'var(--text-muted)' : 'var(--accent-primary)',
                  fontSize: '0.8125rem',
                  cursor: resendTimer > 0 ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontWeight: 600
                }}
              >
                <LuRotateCcw size={14} />
                <span>{resendTimer > 0 ? `Gửi lại sau (${resendTimer}s)` : 'Gửi lại mã OTP'}</span>
              </button>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setForgotStep(1)}
                  disabled={forgotLoading}
                >
                  Quay lại
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={forgotLoading}
                >
                  {forgotLoading ? 'Đang đổi mật khẩu...' : 'Xác nhận'}
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};

export default LoginPage;
