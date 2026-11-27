const mongoose = require('mongoose');

const attendanceAuditLogSchema = new mongoose.Schema(
  {
    attendanceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Attendance',
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    modifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    oldCheckIn: {
      type: Date,
      default: null,
    },
    newCheckIn: {
      type: Date,
      default: null,
    },
    oldCheckOut: {
      type: Date,
      default: null,
    },
    newCheckOut: {
      type: Date,
      default: null,
    },
    oldStatus: {
      type: String,
      default: '',
    },
    newStatus: {
      type: String,
      default: '',
    },
    reason: {
      type: String,
      required: [true, 'Vui lòng cung cấp lý do điều chỉnh chấm công (Audit Trail)'],
      trim: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('AttendanceAuditLog', attendanceAuditLogSchema);
