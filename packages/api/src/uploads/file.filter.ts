import { BadRequestException } from '@nestjs/common';
import { Request } from 'express';
import { validateMimetype } from './mimetypes';

export function fileFilter(validTypes: string[]) {
  return (
    req: Request,
    file: Express.Multer.File,
    callback: (error: Error | null, acceptFile: boolean) => void,
  ): void => {
    const type = validateMimetype(file.mimetype);
    // biome-ignore lint/complexity/useIndexOf: pre-existing, kept when switching from ESLint
    const isValid = validTypes.findIndex((t) => t === type) !== -1;
    if (!isValid) {
      // biome-ignore lint/correctness/noVoidTypeReturn: pre-existing, kept when switching from ESLint
      return callback(
        new BadRequestException(`Invalid file type ${file.mimetype}.`),
        false,
      );
    }
    // biome-ignore lint/correctness/noVoidTypeReturn: pre-existing, kept when switching from ESLint
    return callback(null, true);
  };
}
