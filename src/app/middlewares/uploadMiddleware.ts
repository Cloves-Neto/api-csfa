import multer from "multer";
import { Request } from "express";

// Armazena o arquivo temporariamente na memória RAM para validação de Magic Bytes e gravação no volume local
const storage = multer.memoryStorage();

// Limite padrão de 50MB para imagens e mídias
const MAX_MEDIA_FILE_SIZE = 50 * 1024 * 1024; // 50MB

// Limite expandido de 200MB para importação de calendários e arquivos pesados
const MAX_CALENDAR_FILE_SIZE = 200 * 1024 * 1024; // 200MB

const mediaFilter = (
  _req: Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  const allowedMimeTypes = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "image/svg+xml",
    "application/pdf",
  ];

  if (allowedMimeTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`Tipo de arquivo inválido (${file.mimetype}). Tipos aceitos: JPG, PNG, WEBP, GIF, SVG e PDF.`));
  }
};

const calendarCsvFilter = (
  _req: Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  const isCsv =
    file.mimetype.includes("csv") ||
    file.mimetype.includes("excel") ||
    file.mimetype.includes("text/plain") ||
    file.originalname.toLowerCase().endsWith(".csv");

  if (isCsv) {
    cb(null, true);
  } else {
    cb(new Error("Formato inválido. Por favor, envie um arquivo no formato CSV (.csv)."));
  }
};

export const upload = multer({
  storage,
  limits: {
    fileSize: MAX_MEDIA_FILE_SIZE,
  },
  fileFilter: mediaFilter,
});

export const uploadCalendar = multer({
  storage,
  limits: {
    fileSize: MAX_CALENDAR_FILE_SIZE,
  },
  fileFilter: calendarCsvFilter,
});

const schoolMaterialFilter = (
  _req: Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  const allowedMimeTypes = [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ];

  if (allowedMimeTypes.includes(file.mimetype) || file.originalname.toLowerCase().endsWith('.doc') || file.originalname.toLowerCase().endsWith('.docx') || file.originalname.toLowerCase().endsWith('.pdf')) {
    cb(null, true);
  } else {
    cb(new Error(`Tipo de arquivo inválido (${file.mimetype}). Apenas Word e PDF são permitidos.`));
  }
};

export const uploadSchoolMaterial = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB
  },
  fileFilter: schoolMaterialFilter,
});

// Filtro estrito para Currículos (RN07: exclusivamente .pdf e .docx)
const cvFilter = (
  _req: Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  const allowedMimeTypes = [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ];
  const lowerName = file.originalname.toLowerCase();
  const allowedExt = lowerName.endsWith(".pdf") || lowerName.endsWith(".docx");

  if (allowedMimeTypes.includes(file.mimetype) || allowedExt) {
    cb(null, true);
  } else {
    cb(new Error("Formato inválido para currículo. Envie exclusivamente arquivos .pdf ou .docx."));
  }
};

export const uploadCv = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB
  },
  fileFilter: cvFilter,
});

// Filtro exclusivo para imagens da Galeria
const galleryImageFilter = (
  _req: Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  const allowedMimeTypes = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "image/svg+xml",
  ];

  if (allowedMimeTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`Tipo de arquivo inválido para galeria (${file.mimetype}). Envie apenas imagens.`));
  }
};

export const uploadGallery = multer({
  storage,
  limits: {
    fileSize: MAX_MEDIA_FILE_SIZE,
  },
  fileFilter: galleryImageFilter,
});

