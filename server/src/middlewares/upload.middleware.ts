import multer from 'multer';

// Keep uploaded files in memory buffer for immediate byte inspection and Sharp re-encoding
const storage = multer.memoryStorage();

export const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB
    files: 1,
  },
});

export const uploadSingle = (fieldName = 'file') => upload.single(fieldName);
