const mongoose = require('mongoose');

const overtimeRequestSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  department: {
    type: String, // Or ObjectId, depends on User model. In User it's ObjectId, but some legacy data has String.
    required: true,
  },
  date: {
    type: String, // 'YYYY-MM-DD' - links to WorkSchedule.date
    required: true,
  },
  requestedStartTime: {
    type: String, // 'HH:mm'
    required: true,
  },
  requestedEndTime: {
    type: String, // 'HH:mm'
    required: true,
  },
  reason: {
    type: String,
    required: true,
  },
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'cancelled', 'completed'],
    default: 'pending',
  },
  approverId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  approvedAt: {
    type: Date,
    default: null,
  },
  rejectedAt: {
    type: Date,
    default: null,
  },
  rejectionReason: {
    type: String,
    default: '',
  },
  actualStartTime: {
    type: Date,
    default: null,
  },
  actualEndTime: {
    type: Date,
    default: null,
  },
  validOtMinutes: {
    type: Number,
    default: 0,
  },
  note: {
    type: String,
    default: '',
  }
}, { timestamps: true });

module.exports = mongoose.model('OvertimeRequest', overtimeRequestSchema);
