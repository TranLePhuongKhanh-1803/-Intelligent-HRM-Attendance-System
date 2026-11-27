const mongoose = require('mongoose');

const recruitmentProposalSchema = new mongoose.Schema(
  {
    proposer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      required: [true, 'Vui lòng chọn phòng ban tuyển dụng'],
    },
    positionTitle: {
      type: String,
      required: [true, 'Vui lòng nhập vị trí/chức danh cần tuyển'],
      trim: true,
    },
    quantity: {
      type: Number,
      required: [true, 'Số lượng tuyển dụng là bắt buộc'],
      min: [1, 'Số lượng tuyển dụng phải lớn hơn 0'],
    },
    expectedSalary: {
      type: Number,
      default: 0,
    },
    reason: {
      type: String,
      enum: ['Replacement', 'Expansion', 'New_Project'],
      default: 'Expansion',
    },
    requirements: {
      type: String,
      trim: true,
    },
    expectedStartDate: {
      type: Date,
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

module.exports = mongoose.model('RecruitmentProposal', recruitmentProposalSchema);
