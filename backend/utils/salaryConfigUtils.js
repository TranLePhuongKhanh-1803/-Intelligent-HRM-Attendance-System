const SalaryConfig = require('../models/SalaryConfig');

/**
 * Get a map of all configuration values valid on a specific date.
 * If multiple configs for the same key exist, the one with the latest effectiveFrom (that is <= targetDate) is used.
 * Normally there should be no overlaps due to CRUD validations, but this query handles it safely.
 * @param {Date} targetDate 
 * @returns {Map<String, any>} Map of key -> value
 */
const getSalaryConfigsForDate = async (targetDate) => {
  const configs = await SalaryConfig.find({
    isActive: true,
    effectiveFrom: { $lte: targetDate },
    $or: [
      { effectiveTo: null },
      { effectiveTo: { $gte: targetDate } }
    ]
  }).sort({ effectiveFrom: 1 }); // Ascending so later overrides earlier if overlap happens

  const configMap = new Map();
  configs.forEach(cfg => {
    configMap.set(cfg.key, cfg.value);
  });
  
  return configMap;
};

/**
 * Batch loads configs for a month/year.
 * Uses the last day of the month as the target date for payroll configurations.
 */
const getMonthlyConfigMap = async (month, year) => {
  // Last millisecond of the given month
  const targetDate = new Date(year, month, 0, 23, 59, 59, 999);
  return await getSalaryConfigsForDate(targetDate);
};

const getRequiredConfig = (configMap, key) => {
  if (!configMap.has(key)) {
    throw new Error(`Cấu hình lương bị thiếu: Bắt buộc phải có '${key}' để tính lương. Vui lòng thêm trong Quản lý Cấu hình Lương.`);
  }
  return configMap.get(key);
};

module.exports = {
  getSalaryConfigsForDate,
  getMonthlyConfigMap,
  getRequiredConfig
};
