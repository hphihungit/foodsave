import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { randomCode } from '../utils';
import { requireAuth } from '../middleware/auth';

export const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads');

/** Accepted types → file extension. The client's own file name and extension are never trusted. */
const EXTENSIONS: Record<string, string> = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'image/heic': '.heic' };

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (_req, file, cb) => cb(null, `${Date.now()}-${randomCode(8)}${EXTENSIONS[file.mimetype]}`),
  }),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, Object.hasOwn(EXTENSIONS, file.mimetype)),
});

const r = Router();

/** Returns a path like "/uploads/xyz.jpg"; the app prefixes it with the server URL. */
r.post('/', requireAuth, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'Chỉ chấp nhận file ảnh' });
  res.status(201).json({ url: `/uploads/${req.file.filename}` });
});

export default r;
