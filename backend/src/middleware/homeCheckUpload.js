const multer = require('multer');

const ALLOWED_IMAGE = ['image/jpeg', 'image/png', 'image/webp'];
const ALLOWED_VIDEO = ['video/mp4', 'video/quicktime', 'video/x-msvideo', 'video/webm'];
const MAX_IMAGE_MB = 10;
const MAX_VIDEO_MB = 50;

const homeCheckUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_VIDEO_MB * 1024 * 1024 }, // cap at the larger limit
  fileFilter: (req, file, cb) => {
    if ([...ALLOWED_IMAGE, ...ALLOWED_VIDEO].includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file type. Upload a JPEG, PNG, WebP image or MP4/MOV/WebM video.`));
    }
  },
});

// Validate per-type size after multer accepts the file
function validateHomeCheckFile(req, res, next) {
  const file = req.file;
  if (!file) return next();
  const isImage = ALLOWED_IMAGE.includes(file.mimetype);
  const maxBytes = (isImage ? MAX_IMAGE_MB : MAX_VIDEO_MB) * 1024 * 1024;
  if (file.size > maxBytes) {
    return res.status(400).json({
      success: false,
      message: isImage
        ? `Image must be under ${MAX_IMAGE_MB} MB`
        : `Video must be under ${MAX_VIDEO_MB} MB`,
    });
  }
  next();
}

module.exports = { homeCheckUpload, validateHomeCheckFile };
