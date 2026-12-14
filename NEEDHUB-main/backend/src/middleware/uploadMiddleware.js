const multer = require('multer');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    cb(null, ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.mimetype));
  },
});

module.exports = upload;

const isValidImage = (file) => {
  const buffer = file.buffer;
  if (!buffer) return false;
  if (file.mimetype === 'image/jpeg') return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (file.mimetype === 'image/png') return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (file.mimetype === 'image/webp') {
    return buffer.length >= 12
      && buffer.toString('ascii', 0, 4) === 'RIFF'
      && buffer.toString('ascii', 8, 12) === 'WEBP';
  }
  return false;
};

const isValidDocument = (file) => {
  if (file.mimetype === 'application/pdf') return file.buffer?.toString('ascii', 0, 5) === '%PDF-';
  return isValidImage(file);
};

const validateUploads = (validator, message) => (req, res, next) => {
  const files = req.files || (req.file ? [req.file] : []);
  if (files.some((file) => !validator(file))) {
    return res.status(400).json({ success: false, message });
  }
  return next();
};

module.exports.validateImages = validateUploads(isValidImage, 'Uploads must contain valid JPEG, PNG, or WebP image files');
module.exports.validateDocuments = validateUploads(isValidDocument, 'Documents must be valid JPEG, PNG, WebP, or PDF files');
