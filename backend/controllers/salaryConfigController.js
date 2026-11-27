const SalaryConfig = require('../models/SalaryConfig');

const DEFAULT_SALARY_CONFIGS = [
  { key: 'STANDARD_WORK_HOURS', name: 'Giờ làm việc tiêu chuẩn / ngày', value: 8, valueType: 'number', category: 'attendance', description: 'Số giờ làm việc hành chính tiêu chuẩn trong 1 ngày (8 giờ)' },
  { key: 'WORKDAY_HALF_DAY_MINUTES', name: 'Ngưỡng tính nửa ngày công (phút)', value: 240, valueType: 'number', category: 'attendance', description: 'Số phút làm việc thực tế tối thiểu để được tính 0.5 ngày công (240 phút)' },
  { key: 'WORKDAY_FULL_DAY_MINUTES', name: 'Ngưỡng tính đủ 1 ngày công (phút)', value: 450, valueType: 'number', category: 'attendance', description: 'Số phút làm việc thực tế tối thiểu để được tính 1.0 ngày công (450 phút)' },
  { key: 'OVERTIME_WEEKDAY_MULTIPLIER', name: 'Hệ số OT Ngày thường', value: 1.5, valueType: 'number', category: 'overtime', description: 'Hệ số nhân lương làm thêm giờ vào ngày thường (150%)' },
  { key: 'OVERTIME_WEEKEND_MULTIPLIER', name: 'Hệ số OT Cuối tuần', value: 2.0, valueType: 'number', category: 'overtime', description: 'Hệ số nhân lương làm thêm giờ vào ngày nghỉ cuối tuần (200%)' },
  { key: 'OVERTIME_HOLIDAY_MULTIPLIER', name: 'Hệ số OT Ngày lễ / Tết', value: 3.0, valueType: 'number', category: 'overtime', description: 'Hệ số nhân lương làm thêm giờ vào ngày lễ, Tết (300%)' },
  { key: 'INSURANCE_RATE', name: 'Tỷ lệ trích Bảo hiểm bắt buộc (BHXH/BHYT/BHTN)', value: 10.5, valueType: 'percentage', category: 'insurance', description: 'Tổng tỷ lệ khấu trừ BHXH (8%) + BHYT (1.5%) + BHTN (1%) của người lao động (10.5%)' },
  { key: 'INSURANCE_MIN_DAYS', name: 'Số ngày công tối thiểu trích đóng Bảo hiểm', value: 14, valueType: 'number', category: 'insurance', description: 'Số ngày công hưởng lương tối thiểu trong tháng để áp dụng trích đóng bảo hiểm (14 ngày)' },
  { key: 'LATE_PENALTY_TIER_1', name: 'Phạt đi trễ Mức 1 (6 - 15 phút)', value: 20000, valueType: 'number', category: 'penalty', description: 'Mức phạt kỷ luật khi đi trễ từ 6 đến 15 phút (VNĐ/lần)' },
  { key: 'LATE_PENALTY_TIER_2', name: 'Phạt đi trễ Mức 2 (16 - 30 phút)', value: 50000, valueType: 'number', category: 'penalty', description: 'Mức phạt kỷ luật khi đi trễ từ 16 đến 30 phút (VNĐ/lần)' },
  { key: 'LATE_PENALTY_TIER_3', name: 'Phạt đi trễ Mức 3 (> 30 phút)', value: 100000, valueType: 'number', category: 'penalty', description: 'Mức phạt kỷ luật khi đi trễ trên 30 phút (VNĐ/lần)' },
  { key: 'LUNCH_ALLOWANCE_MONTHLY', name: 'Phụ cấp ăn trưa định mức', value: 730000, valueType: 'number', category: 'allowance', description: 'Định mức phụ cấp tiền ăn giữa ca chuẩn hàng tháng (VNĐ/tháng)' },
];

// @desc    Get all salary configurations (auto-seeds standard defaults if empty)
// @route   GET /api/salary-config
// @access  Admin/HR
const getConfigs = async (req, res) => {
  try {
    const totalCount = await SalaryConfig.countDocuments();
    if (totalCount === 0) {
      const effDate = new Date('2025-01-01T00:00:00.000Z');
      await SalaryConfig.insertMany(
        DEFAULT_SALARY_CONFIGS.map(cfg => ({
          ...cfg,
          isActive: true,
          effectiveFrom: effDate,
          createdBy: req.user?._id,
          updatedBy: req.user?._id,
        }))
      );
    }

    const configs = await SalaryConfig.find()
      .populate('createdBy', 'name')
      .populate('updatedBy', 'name')
      .sort({ key: 1, effectiveFrom: -1 });
    res.json(configs);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Create new salary config
// @route   POST /api/salary-config
// @access  Admin/HR
const createConfig = async (req, res) => {
  try {
    const { key, name, value, valueType, category, description, effectiveFrom, effectiveTo } = req.body;

    if (!key || value === undefined || !valueType || !category || !effectiveFrom) {
      return res.status(400).json({ message: 'Vui lòng cung cấp đủ thông tin bắt buộc.' });
    }

    const effFromDate = new Date(effectiveFrom);
    const effToDate = effectiveTo ? new Date(effectiveTo) : null;

    // Check overlap
    const overlapQuery = {
      key,
      isActive: true,
      effectiveFrom: { $lte: effToDate || new Date('2099-12-31') },
      $or: [
        { effectiveTo: null },
        { effectiveTo: { $gte: effFromDate } }
      ]
    };
    const overlap = await SalaryConfig.findOne(overlapQuery);

    if (overlap) {
      return res.status(400).json({ message: `Cấu hình '${key}' đã tồn tại và có thời gian hiệu lực trùng lặp.` });
    }

    const config = await SalaryConfig.create({
      key, name, value, valueType, category, description, 
      effectiveFrom: effFromDate, 
      effectiveTo: effToDate,
      createdBy: req.user._id,
      updatedBy: req.user._id
    });

    res.status(201).json(config);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Update salary config
// @route   PUT /api/salary-config/:id
// @access  Admin/HR
const updateConfig = async (req, res) => {
  try {
    const { value, effectiveFrom, effectiveTo, isActive, description } = req.body;
    
    const config = await SalaryConfig.findById(req.params.id);
    if (!config) return res.status(404).json({ message: 'Không tìm thấy cấu hình.' });

    const effFromDate = effectiveFrom ? new Date(effectiveFrom) : config.effectiveFrom;
    const effToDate = effectiveTo !== undefined ? (effectiveTo ? new Date(effectiveTo) : null) : config.effectiveTo;
    const activeStat = isActive !== undefined ? isActive : config.isActive;

    // Check overlap if active and dates changed
    if (activeStat) {
        const overlapQuery = {
            _id: { $ne: config._id },
            key: config.key,
            isActive: true,
            effectiveFrom: { $lte: effToDate || new Date('2099-12-31') },
            $or: [
              { effectiveTo: null },
              { effectiveTo: { $gte: effFromDate } }
            ]
        };
        const overlap = await SalaryConfig.findOne(overlapQuery);
        if (overlap) {
            return res.status(400).json({ message: `Thời gian hiệu lực mới bị trùng lặp với cấu hình đang hoạt động khác của '${config.key}'.` });
        }
    }

    if (value !== undefined) config.value = value;
    if (description !== undefined) config.description = description;
    config.effectiveFrom = effFromDate;
    config.effectiveTo = effToDate;
    config.isActive = activeStat;
    config.updatedBy = req.user._id;

    await config.save();
    res.json(config);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Delete/Deactivate config (Soft delete essentially if used, but here we just set isActive=false to preserve history)
// @route   DELETE /api/salary-config/:id
// @access  Admin/HR
const deleteConfig = async (req, res) => {
  try {
    const config = await SalaryConfig.findById(req.params.id);
    if (!config) return res.status(404).json({ message: 'Không tìm thấy cấu hình.' });

    config.isActive = false;
    config.updatedBy = req.user._id;
    await config.save();

    res.json({ message: 'Đã vô hiệu hóa cấu hình, lịch sử vẫn được giữ nguyên.', config });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

module.exports = {
  getConfigs,
  createConfig,
  updateConfig,
  deleteConfig
};
