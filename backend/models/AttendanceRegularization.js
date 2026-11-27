const mongoose = require('mongoose');

const attendanceRegularizationSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      default: null,
    },
    date: {
      type: Date,
      required: [true, 'Vui lòng chọn ngày cần giải trình'],
    },
    reasonType: {
      type: String,
      enum: ['forgot_checkin', 'forgot_checkout', 'device_error', 'business_trip'],
      required: [true, 'Vui lòng chọn loại giải trình'],
    },
    proposedCheckIn: {
      type: Date,
      default: null,
    },
    proposedCheckOut: {
      type: Date,
      default: null,
    },
    reason: {
      type: String,
      required: [true, 'Vui lòng nhập lý do giải trình chi tiết'],
      trim: true,
    },
    evidenceUrl: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
    },
    reviewer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewNote: {
      type: String,
      default: '',
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('AttendanceRegularization', attendanceRegularizationSchema);
