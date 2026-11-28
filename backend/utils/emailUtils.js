const tls = require('tls');

/**
 * Send password reset OTP email using native Node.js TLS (SMTPS port 465)
 * Zero external dependencies required.
 */
function sendOtpEmail({ to, userName, otp }) {
  return new Promise((resolve, reject) => {
    const host = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
    const port = Number(process.env.SMTP_PORT || 465);
    const user = (process.env.SMTP_USER || '').trim();
    const pass = (process.env.SMTP_PASS || '').replace(/\s+/g, '');

    if (!user || !pass) {
      return reject(new Error('Chưa cấu hình đầy đủ SMTP_USER hoặc SMTP_PASS trong .env'));
    }

    const subject = '[HRM Smart Attendance] Mã xác thực OTP đặt lại mật khẩu';
    const encodedSubject = `=?UTF-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`;

    const htmlBody = `
      <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background: linear-gradient(135deg, #2563eb, #1e40af); color: #ffffff; padding: 24px;">
          <h2 style="margin: 0; font-size: 20px;">Hệ thống Quản trị Nhân sự & Chấm công AI (HRM)</h2>
          <p style="margin: 6px 0 0; font-size: 13px; opacity: 0.9;">Yêu cầu khôi phục mật khẩu tài khoản</p>
        </div>
        <div style="padding: 24px; color: #1e293b; background: #ffffff;">
          <p style="margin-top: 0;">Xin chào <strong>${userName || to}</strong>,</p>
          <p>Hệ thống vừa nhận được yêu cầu đặt lại mật khẩu cho tài khoản liên kết với địa chỉ email <strong>${to}</strong>.</p>
          <p>Mã xác thực OTP gồm 6 chữ số của bạn là:</p>
          <div style="margin: 20px 0; text-align: center;">
            <span style="display: inline-block; font-size: 28px; font-weight: 800; letter-spacing: 8px; color: #1d4ed8; background: #eff6ff; border: 1px dashed #93c5fd; padding: 14px 28px; border-radius: 10px;">
              ${otp}
            </span>
          </div>
          <p style="font-size: 13px; color: #64748b;">
            • Mã này có hiệu lực trong vòng <strong>10 phút</strong>.<br/>
            • Tuyệt đối không chia sẻ mã OTP này cho bất kỳ ai.<br/>
            • Nếu bạn không yêu cầu đổi mật khẩu, vui lòng bỏ qua email này.
          </p>
        </div>
        <div style="background: #f8fafc; padding: 14px 24px; text-align: center; font-size: 12px; color: #94a3b8; border-top: 1px solid #e2e8f0;">
          © ${new Date().getFullYear()} Intelligent HRM & Face/GPS Attendance System — https://hrmsystem.online
        </div>
      </div>
    `.trim();

    const base64Html = Buffer.from(htmlBody, 'utf8')
      .toString('base64')
      .replace(/(.{76})/g, '$1\r\n');

    const rawMessage = [
      `From: "HRM Smart System" <${user}>`,
      `To: <${to}>`,
      `Subject: ${encodedSubject}`,
      'MIME-Version: 1.0',
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      base64Html,
      '.'
    ].join('\r\n');

    const commands = [
      `EHLO hrmsystem.online`,
      `AUTH LOGIN`,
      Buffer.from(user, 'utf8').toString('base64'),
      Buffer.from(pass, 'utf8').toString('base64'),
      `MAIL FROM:<${user}>`,
      `RCPT TO:<${to}>`,
      `DATA`,
      rawMessage,
      `QUIT`
    ];

    let step = 0;
    let buffer = '';
    let settled = false;

    const socket = tls.connect(
      { host, port, servername: host, rejectUnauthorized: false },
      () => {}
    );

    socket.setTimeout(15000, () => {
      if (!settled) {
        settled = true;
        socket.destroy();
        reject(new Error('Kết nối SMTP quá thời gian chờ (Timeout 15s)'));
      }
    });

    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split('\r\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (!line || line.length < 3) continue;
        // Multi-line response continues with '-' at index 3 (e.g. "250-SIZE...")
        if (line[3] === '-') continue;

        const code = parseInt(line.slice(0, 3), 10);
        if (code >= 400) {
          if (!settled) {
            settled = true;
            socket.end();
            return reject(new Error(`SMTP Error (${code}): ${line}`));
          }
          return;
        }

        if (step < commands.length) {
          const cmd = commands[step++];
          socket.write(cmd + '\r\n');
        } else if (!settled) {
          settled = true;
          socket.end();
          resolve(true);
        }
      }
    });

    socket.on('error', (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });

    socket.on('end', () => {
      if (!settled) {
        settled = true;
        resolve(true);
      }
    });
  });
}

module.exports = { sendOtpEmail };
