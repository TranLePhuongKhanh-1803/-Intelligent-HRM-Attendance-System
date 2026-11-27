require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const connectDB = require('./config/db');

// Route imports
const authRoutes = require('./routes/authRoutes');
const employeeRoutes = require('./routes/employeeRoutes');
const attendanceRoutes = require('./routes/attendanceRoutes');
const salaryRoutes = require('./routes/salaryRoutes');
const leaveRoutes = require('./routes/leaveRoutes');
const eventRoutes = require('./routes/eventRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const statsRoutes = require('./routes/statsRoutes');
const departmentRoutes = require('./routes/departmentRoutes');
const positionRoutes = require('./routes/positionRoutes');
const contractRoutes = require('./routes/contractRoutes');
const shiftRoutes = require('./routes/shiftRoutes');
const workScheduleRoutes = require('./routes/workScheduleRoutes');
const overtimeRoutes = require('./routes/overtimeRoutes');
const salaryConfigRoutes = require('./routes/salaryConfigRoutes');
const payslipRoutes = require('./routes/payslipRoutes');
const aiRoutes = require('./routes/aiRoutes');
const regularizationRoutes = require('./routes/regularizationRoutes');
const rewardRoutes = require('./routes/rewardRoutes');
const recruitmentRoutes = require('./routes/recruitmentRoutes');

const app = express();
const server = http.createServer(app);

const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:3000',
  'https://hrmsystem.online',
  'http://hrmsystem.online',
  ...(process.env.CLIENT_URL ? [process.env.CLIENT_URL] : []),
];

// Socket.IO setup
const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST'],
  },
});

// Make io accessible in routes
app.set('io', io);

// Security HTTP Headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Middleware
app.use(cors({
  origin: allowedOrigins,
  credentials: true,
}));
app.use(express.json({ limit: '10mb' })); // Large limit for face data
app.use(express.urlencoded({ extended: true }));

const announcementRoutes = require('./routes/announcementRoutes');

// Connect to MongoDB
connectDB();

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/salary', salaryRoutes);
app.use('/api/leaves', leaveRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/announcements', announcementRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/api/positions', positionRoutes);
app.use('/api/contracts', contractRoutes);
app.use('/api/shifts', shiftRoutes);
app.use('/api/work-schedules', workScheduleRoutes);
app.use('/api/overtime', overtimeRoutes);
app.use('/api/salary-config', salaryConfigRoutes);
app.use('/api/payslips', payslipRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/regularizations', regularizationRoutes);
app.use('/api/rewards', rewardRoutes);
app.use('/api/recruitments', recruitmentRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// Socket.IO connection handling
io.on('connection', (socket) => {
  console.log(`🔌 Client connected: ${socket.id}`);

  socket.on('join:admin', () => {
    socket.join('admin-room');
    console.log(`👤 Admin joined room: ${socket.id}`);
  });

  socket.on('join:user', (userId) => {
    socket.join(`user:${userId}`);
    console.log(`👤 User ${userId} joined room: ${socket.id}`);
  });

  socket.on('disconnect', () => {
    console.log(`❌ Client disconnected: ${socket.id}`);
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ message: 'Lỗi server nội bộ.' });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ message: 'Không tìm thấy endpoint.' });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📡 Socket.IO ready`);
});

module.exports = { app, server, io };
