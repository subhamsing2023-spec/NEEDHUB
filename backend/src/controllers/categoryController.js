const Category = require('../models/Category');
const { success } = require('../utils/apiResponse');

exports.list = async (req, res) => {
  const categories = await Category.find({ isActive: true }).sort('name');
  return success(res, categories);
};

exports.adminList = async (req, res) => {
  const categories = await Category.find().sort('name');
  return success(res, categories);
};

exports.create = async (req, res) => {
  const category = await Category.create(req.body);
  return success(res, category, 'Category created', 201);
};

exports.update = async (req, res) => {
  const category = await Category.findByIdAndUpdate(
    req.params.id,
    req.body,
    { new: true, runValidators: true },
  );
  if (!category) return res.status(404).json({ success: false, message: 'Category not found' });
  return success(res, category, 'Category updated');
};

exports.remove = async (req, res) => {
  const category = await Category.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true });
  if (!category) return res.status(404).json({ success: false, message: 'Category not found' });
  return success(res, category, 'Category removed');
};
