import { Injectable, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary } from 'cloudinary';
import * as streamifier from 'streamifier';

export interface UploadResult {
  url: string;
  publicId: string;
  width?: number;
  height?: number;
  format?: string;
  bytes?: number;
}

@Injectable()
export class UploadService {
  constructor(private readonly configService: ConfigService) {
    cloudinary.config({
      cloud_name: this.configService.get('CLOUDINARY_CLOUD_NAME'),
      api_key: this.configService.get('CLOUDINARY_API_KEY'),
      api_secret: this.configService.get('CLOUDINARY_API_SECRET'),
    });
  }

  async uploadImage(
    file: Express.Multer.File,
    folder: string,
    options?: { width?: number; height?: number },
  ): Promise<UploadResult> {
    this.validateImageFile(file);

    return new Promise((resolve, reject) => {
      const transformation: any[] = [{ quality: 'auto:good', fetch_format: 'auto' }];

      if (options?.width || options?.height) {
        transformation.push({
          width: options.width || 1200,
          height: options.height || 1200,
          crop: 'limit',
        });
      }

      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder: `mall-store/${folder}`,
          resource_type: 'image',
          transformation,
        },
        (error, result) => {
          if (error) return reject(new BadRequestException('Image upload failed: ' + error.message));
          resolve({
            url: result.secure_url,
            publicId: result.public_id,
            width: result.width,
            height: result.height,
            format: result.format,
            bytes: result.bytes,
          });
        },
      );

      streamifier.createReadStream(file.buffer).pipe(uploadStream);
    });
  }

  async uploadMultipleImages(files: Express.Multer.File[], folder: string): Promise<UploadResult[]> {
    return Promise.all(files.map((file) => this.uploadImage(file, folder)));
  }

  async deleteImage(publicId: string): Promise<void> {
    await cloudinary.uploader.destroy(publicId);
  }

  async deleteMultipleImages(publicIds: string[]): Promise<void> {
    await Promise.all(publicIds.map((id) => this.deleteImage(id)));
  }

  private validateImageFile(file: Express.Multer.File): void {
    const allowedMimeTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowedMimeTypes.includes(file.mimetype)) {
      throw new BadRequestException('Only JPG, PNG and WebP images are allowed');
    }
    if (file.size > 10 * 1024 * 1024) {
      throw new BadRequestException('Image size must not exceed 10MB');
    }
  }
}
