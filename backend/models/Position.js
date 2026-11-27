const mongoose = require('mongoose');

const positionSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Vui lòng nhập tên chức vụ'],
    unique: true,
    trim: true,
  },
  code: {
    type: String,
    required: [true, 'Vui lòng nhập mã chức vụ'],
    unique: true,
    trim: true,
    uppercase: true,
  },
  baseAllowance: {
    type: Number,
    default: 0,
  },
  description: {
    type: String,
    default: '',
  },
  isActive: {
    type: Boolean,
    default: true,
  }
}, { timestamps: true });

module.exports = mongoose.model('Position', positionSchema);
