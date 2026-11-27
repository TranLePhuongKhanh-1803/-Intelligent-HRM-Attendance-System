const mongoose = require('mongoose');

const attendanceSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  date: {
    type: String, // 'YYYY-MM-DD'
    required: true,
  },
  checkIn: {
    type: Date,
    default: null,
  },
  checkOut: {
    type: Date,
    default: null,
  },
  method: {
    type: String,
    enum: ['face', 'qr'],
    required: true,
  },
  status: {
    type: String,
    enum: ['present', 'late', 'absent', 'incomplete'],
    default: 'present',
  },
  shift: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Shift'
  },
  lateMinutes: {
    type: Number,
    default: 0
  },
  earlyLeaveMinutes: {
    type: Number,
    default: 0
  },
  workingMinutes: {
    type: Number,
    default: 0
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  note: {
    type: String,
    default: '',
  },
  emotion: {
    type: String,
    default: null,
  },
  age: {
    type: Number,
    default: null,
  },
  gender: {
    type: String,
    default: null,
  },
  checkInLocation: {
    latitude: { type: Number, default: null },
    longitude: { type: Number, default: null },
    accuracy: { type: Number, default: null },
    distanceMeters: { type: Number, default: null },
    isWithinGeofence: { type: Boolean, default: true },
    locationStatus: {
      type: String,
      enum: ['in_range', 'remote_exempt', 'out_of_range', 'unknown'],
      default: 'in_range',
    },
    officeName: { type: String, default: 'Trụ sở chính' },
  },
  checkOutLocation: {
    latitude: { type: Number, default: null },
    longitude: { type: Number, default: null },
    accuracy: { type: Number, default: null },
    distanceMeters: { type: Number, default: null },
    isWithinGeofence: { type: Boolean, default: true },
    locationStatus: {
      type: String,
      enum: ['in_range', 'remote_exempt', 'out_of_range', 'unknown'],
      default: 'in_range',
    },
    officeName: { type: String, default: 'Trụ sở chính' },
  },
}, {
  timestamps: true,
});

// Compound index to prevent duplicate attendance
attendanceSchema.index({ userId: 1, date: 1 }, { unique: true });

module.exports = mongoose.model('Attendance', attendanceSchema);
