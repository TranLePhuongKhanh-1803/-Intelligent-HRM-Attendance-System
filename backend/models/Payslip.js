const mongoose = require('mongoose');

const payslipSchema = new mongoose.Schema({
  salaryId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Salary',
    required: true,
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  employeeCode: {
    type: String,
  },
  name: {
    type: String,
    required: true,
  },
  department: {
    type: String,
  },
  position: {
    type: String,
  },
  month: {
    type: Number,
    required: true,
    min: 1,
    max: 12,
  },
  year: {
    type: Number,
    required: true,
  },
  dataSnapshot: {
    type: mongoose.Schema.Types.Mixed, // Stores flat JSON of calculation details
    required: true,
  },
  publishedAt: {
    type: Date,
    default: Date.now,
  },
  status: {
    type: String,
    enum: ['unread', 'read', 'complained', 'resolved'],
    default: 'unread',
  },
  complaintNote: {
    type: String,
    default: '',
  },
  complaintAt: {
    type: Date,
    default: null,
  },
  resolutionNote: {
    type: String,
    default: '',
  },
  resolvedAt: {
    type: Date,
    default: null,
  },
  resolvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  }
}, {
  timestamps: true,
});

// Prevent duplicate payslip for same user + month + year
payslipSchema.index({ userId: 1, month: 1, year: 1 }, { unique: true });

module.exports = mongoose.model('Payslip', payslipSchema);
