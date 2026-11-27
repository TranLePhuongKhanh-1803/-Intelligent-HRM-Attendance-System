const Position = require('../models/Position');

exports.getPositions = async (req, res) => {
  try {
    const positions = await Position.find();
    // Clean up any legacy random 3-digit suffix in position codes (e.g. POS_TRUONG_PHO_482 -> POS_TRUONG_PHONG)
    const usedCodes = new Set(positions.map((p) => p.code));
    for (const pos of positions) {
      if (/^POS_[A-Z0-9_]+_\d{3}$/.test(pos.code || '')) {
        const cleanSlug = String(pos.name || '')
          .toUpperCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/Đ/g, 'D')
          .replace(/[^A-Z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 16);
        const cleanCode = `POS_${cleanSlug || 'CHUC_VU'}`;
        if (!usedCodes.has(cleanCode)) {
          usedCodes.add(cleanCode);
          pos.code = cleanCode;
          await pos.save().catch(() => null);
        }
      }
    }
    res.json(positions);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.getPositionById = async (req, res) => {
  try {
    const position = await Position.findById(req.params.id);
    if (!position) return res.status(404).json({ message: 'Không tìm thấy chức vụ' });
    res.json(position);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.createPosition = async (req, res) => {
  try {
    const { name, code, baseAllowance, description, isActive } = req.body;
    const position = await Position.create({ name, code, baseAllowance, description, isActive });
    res.status(201).json(position);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

exports.updatePosition = async (req, res) => {
  try {
    const { name, code, baseAllowance, description, isActive } = req.body;
    const position = await Position.findByIdAndUpdate(
      req.params.id,
      { name, code, baseAllowance, description, isActive },
      { new: true, runValidators: true }
    );
    if (!position) return res.status(404).json({ message: 'Không tìm thấy chức vụ' });
    res.json(position);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

exports.deletePosition = async (req, res) => {
  try {
    const User = require('../models/User');
    const userCount = await User.countDocuments({ position: req.params.id });
    if (userCount > 0) {
      return res.status(400).json({ message: `Không thể xóa chức vụ đang được gán cho ${userCount} nhân viên. Vui lòng chuyển nhân viên sang chức vụ khác trước.` });
    }
    
    const position = await Position.findByIdAndDelete(req.params.id);
    if (!position) return res.status(404).json({ message: 'Không tìm thấy chức vụ' });
    res.json({ message: 'Đã xóa chức vụ' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
