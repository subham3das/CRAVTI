import multer from 'multer';

// Memory storage avoids writing temporary files to ephemeral disks (Render/containers)
const storage = multer.memoryStorage();

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const ALLOWED_DOC_MIMES = new Set([...ALLOWED_IMAGE_MIMES, 'application/pdf']);

const imageFileFilter = (_req, file, cb) => {
  if (ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
    cb(null, true);
  } else {
    const err = new Error('Only image files (JPEG, PNG, WEBP) are allowed.');
    err.statusCode = 400;
    cb(err, false);
  }
};

export const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
  fileFilter: imageFileFilter,
});

const docFileFilter = (_req, file, cb) => {
  if (ALLOWED_DOC_MIMES.has(file.mimetype)) {
    cb(null, true);
  } else {
    const err = new Error('Only images (JPEG, PNG, WEBP) and PDF files are allowed.');
    err.statusCode = 400;
    cb(err, false);
  }
};

export const uploadBankDoc = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB max
  fileFilter: docFileFilter,
});
