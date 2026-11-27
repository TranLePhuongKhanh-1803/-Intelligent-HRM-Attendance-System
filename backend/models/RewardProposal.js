const mongoose = require('mongoose');

const rewardProposalSchema = new mongoose.Schema(
  {
    proposer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Vui lòng chọn nhân viên được đề xuất khen thưởng'],
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
    },
    rewardType: {
      type: String,
      enum: ['KPI', 'Project', 'Monthly_Excellence', 'Special_Contribution'],
      default: 'Monthly_Excellence',
    },
    amount: {
      type: Number,
      required: [true, 'Vui lòng nhập số tiền thưởng hợp lệ'],
      min: [10000, 'Số tiền thưởng tối thiểu là 10.000 VNĐ'],
    },
    reason: {
      type: String,
      required: [true, 'Vui lòng cung cấp lý do và thành tích khen thưởng'],
      trim: true,
    },
    evidenceUrl: {
      type: String,
      trim: true,
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
    },
    reviewer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    reviewNote: {
      type: String,
      trim: true,
    },
    reviewedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('RewardProposal', rewardProposalSchema);
